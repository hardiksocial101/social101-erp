<?php
/**
 * Plugin Name: Social101 Leads
 * Description: Copies enquiries from this website's home, contact and pop-up forms into the Social101 CRM. The forms themselves work as before.
 * Version: 1.0.0
 * Author: Social101
 */

if (!defined('ABSPATH')) {
    exit;
}

if (!defined('S101_LEADS_ENDPOINT')) {
    define('S101_LEADS_ENDPOINT', 'https://app.social101.in/api/public/leads');
}

/** Formidable form keys to copy across, with the name shown on the lead. */
function s101_forms()
{
    return array('home' => 'home page form', 'contact-me' => 'contact page form');
}

/* ---------- Remember which ad or campaign brought a visitor, for 30 days ---------- */

add_action('wp_head', function () {
    ?>
<script>
(function () {
  try {
    var q = new URLSearchParams(location.search), found = {}, any = false;
    ['utm_source', 'utm_medium', 'utm_campaign', 'gclid', 'fbclid'].forEach(function (k) {
      var v = q.get(k);
      if (v) { found[k] = v.slice(0, 200); any = true; }
    });
    if (any) {
      document.cookie = 's101_src=' + encodeURIComponent(JSON.stringify(found)) + ';max-age=2592000;path=/;SameSite=Lax' + (location.protocol === 'https:' ? ';Secure' : '');
    }
  } catch (e) {}
})();
</script>
    <?php
}, 5);

function s101_source()
{
    $out = array();
    if (!empty($_COOKIE['s101_src'])) {
        $data = json_decode(wp_unslash($_COOKIE['s101_src']), true);
        if (is_array($data)) {
            foreach (array('utm_source', 'utm_medium', 'utm_campaign', 'gclid', 'fbclid') as $key) {
                if (!empty($data[$key]) && is_string($data[$key])) {
                    $out[$key] = sanitize_text_field($data[$key]);
                }
            }
        }
    }
    if (!empty($_SERVER['HTTP_REFERER'])) {
        $out['page_url'] = esc_url_raw(wp_unslash($_SERVER['HTTP_REFERER']));
    }
    return $out;
}

/* ---------- Building and delivering an enquiry ---------- */

/** Returns the details to send, or null when there is no way to reply to the person. */
function s101_enquiry($fields, $form)
{
    $name = sanitize_text_field(isset($fields['name']) ? $fields['name'] : '');
    $phone = sanitize_text_field(isset($fields['phone']) ? $fields['phone'] : '');
    $email = sanitize_email(isset($fields['email']) ? $fields['email'] : '');
    if ($email && !is_email($email)) {
        $email = '';
    }
    if (!$phone && !$email) {
        return null;
    }
    $message = sanitize_textarea_field(isset($fields['message']) ? $fields['message'] : '');
    return array_merge(
        array(
            'name' => strlen($name) >= 2 ? $name : 'Website visitor',
            'phone' => $phone,
            'email' => $email,
            'message' => trim($message . "\n(Sent from the " . $form . ')'),
        ),
        s101_source()
    );
}

function s101_post($payload)
{
    $response = wp_remote_post(S101_LEADS_ENDPOINT, array(
        'timeout' => 10,
        'headers' => array('Content-Type' => 'application/json'),
        'body' => wp_json_encode($payload),
    ));
    if (is_wp_error($response)) {
        return array(false, $response->get_error_message());
    }
    $code = (int) wp_remote_retrieve_response_code($response);
    if ($code === 200) {
        return array(true, 'Sent');
    }
    $body = json_decode(wp_remote_retrieve_body($response), true);
    return array(false, 'The CRM answered ' . $code . (!empty($body['error']) ? ': ' . sanitize_text_field($body['error']) : ''));
}

/** Sends one enquiry. If the CRM can't take it, it waits here and is tried again hourly for three days. */
function s101_deliver($payload, $tries = 0)
{
    list($ok, $note) = s101_post($payload);

    $log = get_option('s101_log', array());
    array_unshift($log, array('time' => time(), 'name' => $payload['name'], 'ok' => $ok, 'note' => $note));
    update_option('s101_log', array_slice($log, 0, 25), false);

    if (!$ok && $tries + 1 < 72) {
        $queue = get_option('s101_queue', array());
        $queue[] = array('payload' => $payload, 'tries' => $tries + 1);
        update_option('s101_queue', array_slice($queue, -300), false);
        if (!wp_next_scheduled('s101_retry')) {
            wp_schedule_single_event(time() + ($tries === 0 ? 300 : 3600), 's101_retry');
        }
    }
    return $ok;
}

function s101_retry_queue()
{
    $queue = get_option('s101_queue', array());
    update_option('s101_queue', array(), false);
    foreach ($queue as $item) {
        s101_deliver($item['payload'], $item['tries']);
    }
}
add_action('s101_retry', 's101_retry_queue');

/** Lets the visitor's page finish before we talk to the CRM, so the form never feels slower. */
function s101_release_visitor()
{
    if (function_exists('litespeed_finish_request')) {
        litespeed_finish_request();
    } elseif (function_exists('fastcgi_finish_request')) {
        fastcgi_finish_request();
    }
}

function s101_send_later($payload)
{
    if ($payload) {
        $GLOBALS['s101_pending'][] = $payload;
    }
}

add_action('shutdown', function () {
    if (empty($GLOBALS['s101_pending'])) {
        return;
    }
    $pending = $GLOBALS['s101_pending'];
    $GLOBALS['s101_pending'] = array();
    s101_release_visitor();
    foreach ($pending as $payload) {
        s101_deliver($payload);
    }
}, 100);

/* ---------- Home and contact page forms (Formidable) ---------- */

add_action('frm_after_create_entry', function ($entry_id, $form_id) {
    if (!class_exists('FrmForm') || !class_exists('FrmField') || (is_admin() && !wp_doing_ajax())) {
        return;
    }
    $form = FrmForm::getOne($form_id);
    $forms = s101_forms();
    if (!$form || !isset($forms[$form->form_key])) {
        return;
    }
    $values = isset($_POST['item_meta']) && is_array($_POST['item_meta']) ? wp_unslash($_POST['item_meta']) : array();
    $found = array();
    // Fields are matched by their type and label, so reordering or adding fields doesn't break this.
    foreach (FrmField::get_all_for_form($form->id) as $field) {
        $value = isset($values[$field->id]) ? $values[$field->id] : '';
        $value = trim(is_array($value) ? implode(', ', array_filter($value, 'is_scalar')) : (string) $value);
        if ($value === '') {
            continue;
        }
        if ($field->type === 'email') {
            $found['email'] = $value;
        } elseif ($field->type === 'phone') {
            $found['phone'] = $value;
        } elseif ($field->type === 'textarea') {
            $found['message'] = $value;
        } elseif (stripos($field->name, 'name') !== false && stripos($field->name, 'human') === false) {
            $found['name'] = $value;
        }
    }
    s101_send_later(s101_enquiry($found, $forms[$form->form_key]));
}, 30, 2);

/* ---------- The pop-up "Connect with us" form (theme) ---------- */

function s101_watch_popup_form()
{
    $post = wp_unslash($_POST);
    $payload = s101_enquiry(array(
        'name' => isset($post['name']) ? $post['name'] : '',
        'email' => isset($post['email']) ? $post['email'] : '',
        'message' => isset($post['message']) ? $post['message'] : '',
    ), 'pop-up form');
    if (!$payload) {
        return;
    }
    // The theme answers the browser itself; its answer is read to see whether it accepted the message.
    $GLOBALS['s101_reply'] = '';
    ob_start(function ($output) {
        $GLOBALS['s101_reply'] .= $output;
        return $output;
    });
    add_action('shutdown', function () use ($payload) {
        $reply = json_decode(trim($GLOBALS['s101_reply']), true);
        // 1 means the form was rejected (missing details or failed spam check), 3 that it isn't set up.
        // 2 means only the website's own email failed, so the enquiry is still real.
        if (!is_array($reply) || in_array((int) (isset($reply['error']) ? $reply['error'] : 0), array(1, 3), true)) {
            return;
        }
        s101_release_visitor();
        s101_deliver($payload);
    }, 101);
}
add_action('wp_ajax_ff_submit', 's101_watch_popup_form', 1);
add_action('wp_ajax_nopriv_ff_submit', 's101_watch_popup_form', 1);

/* ---------- Tools > Social101 Leads ---------- */

add_action('admin_menu', function () {
    add_management_page('Social101 Leads', 'Social101 Leads', 'manage_options', 'social101-leads', 's101_admin_page');
});

function s101_admin_page()
{
    if (!current_user_can('manage_options')) {
        return;
    }
    if (isset($_POST['s101_do']) && check_admin_referer('s101_tools')) {
        if ($_POST['s101_do'] === 'retry') {
            s101_retry_queue();
        } elseif ($_POST['s101_do'] === 'test') {
            s101_deliver(s101_enquiry(array('name' => 'Website test', 'phone' => '9000000000', 'message' => 'Test sent from WordPress. Safe to delete.'), 'test button'));
        }
    }
    $log = get_option('s101_log', array());
    $queue = get_option('s101_queue', array());
    echo '<div class="wrap"><h1>Social101 Leads</h1>';
    echo '<p>Enquiries from the home, contact and pop-up forms are copied to ' . esc_html(S101_LEADS_ENDPOINT) . '.</p>';
    echo '<p><strong>' . count($queue) . '</strong> waiting to be sent again.</p><form method="post">';
    wp_nonce_field('s101_tools');
    echo '<button class="button button-primary" name="s101_do" value="test">Send a test enquiry</button> ';
    echo '<button class="button" name="s101_do" value="retry">Send waiting enquiries now</button></form>';
    echo '<h2>Recent</h2><table class="widefat striped"><thead><tr><th>When</th><th>Name</th><th>Result</th></tr></thead><tbody>';
    foreach ($log as $row) {
        echo '<tr><td>' . esc_html(wp_date('j M Y, g:i a', $row['time'])) . '</td><td>' . esc_html($row['name']) . '</td><td>' . ($row['ok'] ? '✅ ' : '❌ ') . esc_html($row['note']) . '</td></tr>';
    }
    if (!$log) {
        echo '<tr><td colspan="3">Nothing sent yet.</td></tr>';
    }
    echo '</tbody></table></div>';
}

register_deactivation_hook(__FILE__, function () {
    wp_clear_scheduled_hook('s101_retry');
});
