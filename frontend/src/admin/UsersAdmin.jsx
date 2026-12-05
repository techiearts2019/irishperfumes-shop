import { toast } from "sonner";
import { useAdmin, PageHead, Card, inputCls } from "@/admin/ui";
import { errMsg, fmtDate } from "@/lib/api";

export default function UsersAdmin() {
  const { data, reload, call } = useAdmin("/users");
  const roles = Array.isArray(data?.roles) ? data.roles : [];
  const users = Array.isArray(data?.users) ? data.users : [];
  const change = async (u, role) => {
    try { await call("patch", `/users/${u.user_id}/role`, { role }); toast.success("Role updated"); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div data-testid="admin-users">
      <PageHead title="Users" sub="People who have signed in. Admins can manage the whole store." />
      <Card className="divide-y divide-[#F0EAE2]">
        {!users.length && <p className="p-6 text-sm text-[#6E645E]">No users yet.</p>}
        {users.map((u) => (
          <div key={u.user_id} className="flex flex-wrap items-center gap-4 p-4" data-testid={`user-row-${u.email}`}>
            <div className="flex-1 min-w-[200px]"><p className="font-medium">{u.name || u.email}</p><p className="text-xs text-[#6E645E]">{u.email} · joined {fmtDate(u.created_at)}</p></div>
            <select data-testid={`user-role-${u.email}`} className={`${inputCls} !w-auto capitalize`} value={u.role} onChange={(e) => change(u, e.target.value)}>
              {roles.map((r) => <option key={r} value={r}>{r === "member" ? "Shopper" : "Admin"}</option>)}
            </select>
          </div>
        ))}
      </Card>
    </div>
  );
}
