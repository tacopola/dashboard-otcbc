import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLE_HINTS, ROLE_LABELS, useUsers } from "@/features/users/api";
import { ROLE_KEYS } from "@/lib/permissions";

// The three fixed roles and what they allow. Change someone's role on User accounts
export function RolesCard() {
  const users = useUsers().data ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Roles</CardTitle>
        <CardDescription>
          Roles decide what people can see and do. Set them on the user accounts page.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border text-sm">
          {ROLE_KEYS.map((role) => {
            const count = users.filter((u) => u.role === role).length;
            return (
              <li key={role} className="flex items-start justify-between gap-3 py-2">
                <span>
                  <span className="font-medium text-foreground">{ROLE_LABELS[role]}</span>
                  <span className="block text-xs text-muted-foreground">{ROLE_HINTS[role]}</span>
                </span>
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  {count} account{count === 1 ? "" : "s"}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
