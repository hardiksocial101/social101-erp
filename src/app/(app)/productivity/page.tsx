import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { dateOnly, formatDate } from "@/lib/date";
import { getDailyProductivity, averageScore } from "@/lib/productivity";

const WINDOW_DAYS = 28;

function scoreVariant(score: number) {
  if (score >= 75) return "default" as const;
  if (score >= 40) return "secondary" as const;
  return "destructive" as const;
}

export default async function ProductivityPage() {
  const session = await verifySession();
  const today = dateOnly();
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - (WINDOW_DAYS - 1));

  const myDays = await getDailyProductivity(session.employeeId, from, today);
  const myAverage = averageScore(myDays);

  const canSeeTeam = session.role === "ADMIN" || session.role === "HR" || session.role === "MANAGER";

  let teamScores: Array<{ id: string; name: string; average: number; daysTracked: number }> = [];
  if (canSeeTeam) {
    const employeeFilter = session.role === "MANAGER" ? { managerId: session.employeeId } : {};
    const employees = await prisma.employee.findMany({
      where: { status: "ACTIVE", ...employeeFilter },
      select: { id: true, firstName: true, lastName: true },
      orderBy: { firstName: "asc" },
    });

    teamScores = await Promise.all(
      employees.map(async (e) => {
        const days = await getDailyProductivity(e.id, from, today);
        return {
          id: e.id,
          name: `${e.firstName} ${e.lastName}`,
          average: averageScore(days),
          daysTracked: days.length,
        };
      })
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Productivity</h1>
        <p className="text-sm text-neutral-500">
          {formatDate(from)} – {formatDate(today)}
        </p>
      </div>

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">My Productivity</TabsTrigger>
          {canSeeTeam && <TabsTrigger value="team">Team</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="space-y-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-neutral-500">4-week average score</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold text-neutral-900">{myAverage}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-neutral-500">Daily breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Todo</TableHead>
                    <TableHead>Completion</TableHead>
                    <TableHead>Report</TableHead>
                    <TableHead>Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...myDays].reverse().map((d) => (
                    <TableRow key={d.date.toISOString()}>
                      <TableCell>{formatDate(d.date)}</TableCell>
                      <TableCell>
                        <Badge variant={d.todoSubmitted ? "default" : "secondary"}>
                          {d.todoSubmitted ? "Submitted" : "Missed"}
                        </Badge>
                      </TableCell>
                      <TableCell>{d.todoCompletionRate}%</TableCell>
                      <TableCell>
                        <Badge variant={d.reportSubmitted ? "default" : "secondary"}>
                          {d.reportSubmitted ? "Filed" : "Missing"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={scoreVariant(d.score)}>{d.score}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {canSeeTeam && (
          <TabsContent value="team">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-neutral-500">
                  {session.role === "MANAGER" ? "Your team" : "Everyone"} — 4-week average
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Average score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teamScores.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell>{t.name}</TableCell>
                        <TableCell>
                          <Badge variant={scoreVariant(t.average)}>{t.average}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
