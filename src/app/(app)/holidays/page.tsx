import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { AddHolidayDialog } from "@/components/holidays/add-holiday-dialog";
import { deleteHoliday } from "@/app/actions/holidays";
import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/date";

export default async function HolidaysPage() {
  const session = await verifySession();
  const canManage = session.role === "ADMIN" || session.role === "HR";

  const holidays = await prisma.holiday.findMany({ orderBy: { date: "asc" } });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Holidays</h1>
          <p className="text-sm text-neutral-500">Company holiday calendar</p>
        </div>
        {canManage && <AddHolidayDialog />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium text-neutral-500">All holidays</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {holidays.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="font-medium">{h.name}</TableCell>
                  <TableCell>{formatDate(h.date)}</TableCell>
                  <TableCell>
                    <Badge variant={h.isOptional ? "secondary" : "default"}>
                      {h.isOptional ? "Optional" : "Mandatory"}
                    </Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <form action={deleteHoliday.bind(null, h.id)}>
                        <Button type="submit" variant="ghost" size="sm">
                          Delete
                        </Button>
                      </form>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {holidays.length === 0 && (
                <TableRow>
                  <TableCell colSpan={canManage ? 4 : 3} className="text-center text-sm text-neutral-500">
                    No holidays added yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
