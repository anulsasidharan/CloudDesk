"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAsync, useDebounced } from "@/lib/hooks";
import { hasRole, humanize } from "@/lib/format";
import { useAuth } from "@/components/layout/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataState } from "@/components/ui/DataState";
import { Pager, Table, Td } from "@/components/ui/Table";
import type { Role } from "@/lib/types";

const ROLES: Role[] = ["viewer", "agent", "admin"];
const PAGE_SIZE = 10;

/** Admin-only role management. Independent of the runtime settings card (its route may be missing). */
export function UserRoles() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const [drafts, setDrafts] = useState<Record<string, Role>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const { data, error, loading, reload } = useAsync(
    () => (hasRole(me.role, "admin") ? api.users({ search: q, page, page_size: PAGE_SIZE }) : Promise.resolve(null)),
    [q, page, me.role],
  );

  if (!hasRole(me.role, "admin")) return null;

  async function save(id: string, email: string, current: Role) {
    const next = drafts[id];
    if (!next || next === current) return;
    if (!window.confirm(`Change ${email} from ${current} to ${next}?`)) return;
    setSaving(id);
    setErrors((e) => ({ ...e, [id]: "" }));
    try {
      await api.setUserRole(id, next);
      setDrafts((d) => {
        const rest = { ...d };
        delete rest[id];
        return rest;
      });
      reload();
    } catch (err) {
      setErrors((e) => ({ ...e, [id]: err instanceof ApiError ? err.detail : "Could not change the role" }));
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card title="Users and roles" className="mb-4">
      <p className="mb-3 text-xs text-slate-500">
        New sign-ups start as viewer. Only an admin can grant agent or admin access.
      </p>
      <input
        aria-label="Search users"
        placeholder="Search email or name"
        className="mb-3 w-72 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      <DataState loading={loading} error={error} onRetry={reload}>
        {data && (
          <>
            <Table headers={["Email", "Name", "Role", "Change"]}>
              {data.items.map((u) => {
                const isMe = u.id === me.id;
                const value = drafts[u.id] ?? u.role;
                return (
                  <tr key={u.id}>
                    <Td>{u.email}</Td>
                    <Td>{u.full_name}</Td>
                    <Td>{humanize(u.role)}</Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Role for ${u.email}`}
                          className="rounded-md border border-slate-300 px-2 py-1 text-sm disabled:opacity-50"
                          value={value}
                          disabled={isMe || saving === u.id}
                          title={isMe ? "You cannot change your own role" : undefined}
                          onChange={(e) => setDrafts((d) => ({ ...d, [u.id]: e.target.value as Role }))}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <Button
                          variant="secondary"
                          disabled={isMe || saving === u.id || value === u.role}
                          onClick={() => void save(u.id, u.email, u.role)}
                        >
                          Save
                        </Button>
                      </div>
                      {errors[u.id] && (
                        <p role="alert" className="mt-1 text-xs text-red-700">
                          {errors[u.id]}
                        </p>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </Table>
            <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />
          </>
        )}
      </DataState>
    </Card>
  );
}
