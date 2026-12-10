import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import AppLayout from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Users,
  Crown,
  Shield,
  UserCheck,
  Building2,
  Handshake,
  HeadsetIcon,
  ChevronDown,
  UserPlus,
  Search,
  X,
  Briefcase,
  UserSearch,
  Headphones,
  Loader2,
  FolderKanban,
  UserCog,
} from "lucide-react";
import type { AppRole } from "@/lib/roles";

const roleConfig: Record<
  AppRole,
  { label: string; icon: any; color: string; level: number; description: string }
> = {
  admin: {
    label: "Admin",
    icon: Crown,
    color: "bg-amber-500/15 text-amber-600 border-amber-500/30",
    level: 0,
    description: "Full platform access, system configuration, billing & user management",
  },
  team_lead: {
    label: "Team Lead",
    icon: Shield,
    color: "bg-blue-500/15 text-blue-600 border-blue-500/30",
    level: 1,
    description: "Operations management, engineer oversight, scheduling & SLA monitoring",
  },
  service_desk: {
    label: "Service Desk",
    icon: Headphones,
    color: "bg-indigo-500/15 text-indigo-600 border-indigo-500/30",
    level: 2,
    description: "Inbound ticket triage, routing rules, client inquiries & billing lookup",
  },
  associate_coordinator: {
    label: "Associate Coordinator",
    icon: HeadsetIcon,
    color: "bg-purple-500/15 text-purple-600 border-purple-500/30",
    level: 2,
    description: "Case mediation, ticket follow-ups, client-engineer liaison, escalation handling",
  },
  employee: {
    label: "Employee",
    icon: Briefcase,
    color: "bg-teal-500/15 text-teal-600 border-teal-500/30",
    level: 2,
    description: "Internal operations, jobs, dispatch tickets, projects, surveys & timesheets",
  },
  partner: {
    label: "Partner",
    icon: Handshake,
    color: "bg-orange-500/15 text-orange-600 border-orange-500/30",
    level: 2,
    description: "Client referrals, revenue tracking, job monitoring for partner clients",
  },
  engineer: {
    label: "Engineer",
    icon: UserCheck,
    color: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
    level: 3,
    description: "Field service execution, job completion, timesheets & availability",
  },
  recruiter: {
    label: "Recruiter",
    icon: UserSearch,
    color: "bg-pink-500/15 text-pink-600 border-pink-500/30",
    level: 3,
    description: "Candidate sourcing and nominations for open field engineering roles",
  },
  client: {
    label: "Client",
    icon: Building2,
    color: "bg-cyan-500/15 text-cyan-600 border-cyan-500/30",
    level: 3,
    description: "Service requests, job tracking, estimates/invoices, support",
  },
  project_director: {
    label: "Project Director",
    icon: FolderKanban,
    color: "bg-violet-500/15 text-violet-600 border-violet-500/30",
    level: 1,
    description: "Multi-site rollout governance, program budgets, milestones & executive client delivery",
  },
  account_manager: {
    label: "Account Manager",
    icon: Briefcase,
    color: "bg-sky-500/15 text-sky-600 border-sky-500/30",
    level: 2,
    description: "Client relationships, contract renewals, estimates, invoicing & account growth",
  },
  hr: {
    label: "HR",
    icon: UserCog,
    color: "bg-rose-500/15 text-rose-600 border-rose-500/30",
    level: 2,
    description: "Onboarding, compliance verification, timesheets, certifications & staff records",
  },
};

const ALL_ROLES = Object.keys(roleConfig) as AppRole[];

const OrgStructure = () => {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  // Assign Role Dialog state
  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<AppRole>("employee");
  const [replaceExisting, setReplaceExisting] = useState(false);

  const { data: profiles = [], isLoading: profilesLoading } = useQuery({
    queryKey: ["org-all-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, full_name, email")
        .order("full_name", { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: roleAssignments = [] } = useQuery({
    queryKey: ["org-role-assignments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("user_id, role");
      if (error) throw error;
      return (data || []) as Array<{ user_id: string; role: AppRole }>;
    },
  });

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    roleAssignments.forEach((r) => {
      counts[r.role] = (counts[r.role] || 0) + 1;
    });
    return counts;
  }, [roleAssignments]);

  const userRolesMap = useMemo(() => {
    const map: Record<string, AppRole[]> = {};
    roleAssignments.forEach((r) => {
      if (!map[r.user_id]) map[r.user_id] = [];
      if (!map[r.user_id].includes(r.role)) map[r.user_id].push(r.role);
    });
    return map;
  }, [roleAssignments]);

  const getUsersByRole = (role: AppRole) => {
    const userIds = new Set(
      roleAssignments.filter((r) => r.role === role).map((r) => r.user_id)
    );
    return profiles.filter((p) => userIds.has(p.user_id));
  };

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return profiles.filter((p) => {
      const roles = userRolesMap[p.user_id] || [];
      if (roleFilter === "unassigned" && roles.length > 0) return false;
      if (roleFilter !== "all" && roleFilter !== "unassigned" && !roles.includes(roleFilter as AppRole)) {
        return false;
      }
      if (!q) return true;
      return (
        (p.full_name || "").toLowerCase().includes(q) ||
        (p.email || "").toLowerCase().includes(q) ||
        roles.some((r) => roleConfig[r]?.label.toLowerCase().includes(q))
      );
    });
  }, [profiles, userRolesMap, searchTerm, roleFilter]);

  const refreshOrgQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["org-role-assignments"] });
    queryClient.invalidateQueries({ queryKey: ["org-all-profiles"] });
    queryClient.invalidateQueries({ queryKey: ["user-role"] });
  };

  const assignRoleMutation = useMutation({
    mutationFn: async () => {
      if (!selectedUserId) throw new Error("Please select a user");
      if (!selectedRole) throw new Error("Please select a role");

      const currentRoles = userRolesMap[selectedUserId] || [];

      if (
        replaceExisting &&
        selectedUserId === currentUser?.id &&
        currentRoles.includes("admin") &&
        selectedRole !== "admin"
      ) {
        throw new Error("You cannot remove your own Admin role.");
      }

      if (replaceExisting && currentRoles.length > 0) {
        const { error: delErr } = await supabase
          .from("user_roles")
          .delete()
          .eq("user_id", selectedUserId);
        if (delErr) throw delErr;
      }

      const { error } = await (supabase.from("user_roles") as any).upsert(
        { user_id: selectedUserId, role: selectedRole },
        { onConflict: "user_id,role" }
      );
      if (error) throw error;
    },
    onSuccess: () => {
      const target = profiles.find((p) => p.user_id === selectedUserId);
      toast.success(
        `Assigned ${roleConfig[selectedRole]?.label || selectedRole} to ${
          target?.full_name || target?.email || "user"
        }`
      );
      refreshOrgQueries();
      setAssignOpen(false);
      setSelectedUserId("");
      setReplaceExisting(false);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to assign role");
    },
  });

  const removeRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AppRole }) => {
      if (userId === currentUser?.id && role === "admin") {
        throw new Error("You cannot remove your own Admin role.");
      }
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("role", role as any);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      toast.success(`Removed ${roleConfig[vars.role]?.label || vars.role} role`);
      refreshOrgQueries();
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to remove role");
    },
  });

  const openAssignForUser = (userId = "") => {
    setSelectedUserId(userId);
    setSelectedRole("employee");
    setReplaceExisting(false);
    setAssignOpen(true);
  };

  const totalUsers = profiles.length;

  const hierarchy: Array<{ roles: AppRole[]; label: string }> = [
    { roles: ["admin"], label: "Leadership" },
    { roles: ["project_director", "team_lead"], label: "Program & Operations Management" },
    {
      roles: ["account_manager", "hr", "service_desk", "associate_coordinator", "employee", "partner"],
      label: "Operations, Internal Staff & Partners",
    },
    { roles: ["engineer", "recruiter", "client"], label: "Field, Talent & Clients" },
  ];

  return (
    <AppLayout title="Organization Structure" subtitle="Hierarchical view of roles, team members & role assignments">
      <div className="space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Assign or revoke platform roles for any registered user.
          </p>
          <Button onClick={() => openAssignForUser()} className="gap-2">
            <UserPlus className="w-4 h-4" />
            Assign Role
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ALL_ROLES.map((key) => {
            const cfg = roleConfig[key];
            const Icon = cfg.icon;
            const count = roleCounts[key] || 0;
            return (
              <Card key={key} className="border-border/50">
                <CardContent className="p-4 text-center">
                  <div className={`w-10 h-10 rounded-xl ${cfg.color} flex items-center justify-center mx-auto mb-2 border`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <p className="text-2xl font-bold font-display text-card-foreground">{count}</p>
                  <p className="text-xs text-muted-foreground">{cfg.label}s</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Role Assignment Directory */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" />
                User Role Assignments
                <Badge variant="secondary" className="text-xs">
                  {filteredMembers.length} shown
                </Badge>
              </CardTitle>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, email, or role…"
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue placeholder="Filter by role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    <SelectItem value="unassigned">No role assigned</SelectItem>
                    {ALL_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {roleConfig[r].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {profilesLoading ? (
              <div className="p-8 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading users…
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No matching users found.
              </div>
            ) : (
              <div className="divide-y divide-border/60 max-h-[420px] overflow-y-auto">
                {filteredMembers.map((member) => {
                  const assigned = userRolesMap[member.user_id] || [];
                  const initials = (member.full_name || member.email || "?")
                    .split(" ")
                    .map((n: string) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2);

                  return (
                    <div
                      key={member.user_id}
                      className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/20"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="w-8 h-8 shrink-0">
                          <AvatarFallback className="text-xs bg-primary/10 text-primary font-semibold">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {member.full_name || "Unnamed User"}
                            {member.user_id === currentUser?.id && (
                              <span className="ml-1.5 text-[10px] text-muted-foreground">(You)</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {member.email || member.user_id}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                        {assigned.length === 0 ? (
                          <Badge variant="outline" className="text-[11px] text-muted-foreground">
                            No role
                          </Badge>
                        ) : (
                          assigned.map((r) => {
                            const cfg = roleConfig[r];
                            const isSelfAdmin =
                              member.user_id === currentUser?.id && r === "admin";
                            return (
                              <Badge
                                key={r}
                                variant="outline"
                                className={`text-[11px] gap-1 pr-1 ${cfg?.color || ""}`}
                              >
                                {cfg?.label || r}
                                {!isSelfAdmin && (
                                  <button
                                    type="button"
                                    title={`Remove ${cfg?.label || r} role`}
                                    disabled={removeRoleMutation.isPending}
                                    onClick={() =>
                                      removeRoleMutation.mutate({
                                        userId: member.user_id,
                                        role: r,
                                      })
                                    }
                                    className="ml-0.5 rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </Badge>
                            );
                          })
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs gap-1 ml-1"
                          onClick={() => openAssignForUser(member.user_id)}
                        >
                          <UserPlus className="w-3 h-3" />
                          Assign
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Org Chart */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              Organization Hierarchy
              <Badge variant="secondary" className="ml-auto text-xs">{totalUsers} Total Members</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-1">
              {hierarchy.map((tier, tierIdx) => (
                <div key={tier.label}>
                  {tierIdx > 0 && (
                    <div className="flex justify-center py-1">
                      <div className="flex flex-col items-center">
                        <div className="w-px h-4 bg-border" />
                        <ChevronDown className="w-4 h-4 text-muted-foreground -mt-1" />
                      </div>
                    </div>
                  )}

                  <div className="bg-muted/30 rounded-xl p-4 border border-border/40">
                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold mb-3">{tier.label}</p>
                    <div className={`grid gap-3 ${tier.roles.length === 1 ? "grid-cols-1 max-w-lg mx-auto" : "grid-cols-1 md:grid-cols-2"}`}>
                      {tier.roles.map((roleKey) => {
                        const cfg = roleConfig[roleKey];
                        const Icon = cfg.icon;
                        const users = getUsersByRole(roleKey);
                        const count = roleCounts[roleKey] || 0;
                        return (
                          <div key={roleKey} className="bg-background rounded-lg border border-border/60 p-4">
                            <div className="flex items-start gap-3 mb-3">
                              <div className={`w-9 h-9 rounded-lg ${cfg.color} flex items-center justify-center border shrink-0`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <h4 className="font-semibold text-sm text-card-foreground">{cfg.label}</h4>
                                  <Badge variant="outline" className="text-[10px] h-5">{count}</Badge>
                                </div>
                                <p className="text-[11px] text-muted-foreground leading-relaxed mt-0.5">{cfg.description}</p>
                              </div>
                            </div>
                            {users.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-border/40">
                                {users.slice(0, 8).map((u: any) => (
                                  <div key={u.user_id} className="flex items-center gap-1.5 bg-muted/50 rounded-full pl-0.5 pr-2 py-0.5">
                                    <Avatar className="w-5 h-5">
                                      <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                                        {u.full_name?.split(" ").map((n: string) => n[0]).join("").slice(0, 2)}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="text-[10px] text-card-foreground truncate max-w-[80px]">{u.full_name}</span>
                                  </div>
                                ))}
                                {users.length > 8 && (
                                  <span className="text-[10px] text-muted-foreground self-center">+{users.length - 8} more</span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Reporting Structure */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Reporting & Escalation Chain</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-card-foreground">Escalation Path</h4>
                {[
                  { from: "Engineer", to: "Team Lead", trigger: "Job issues, availability conflicts" },
                  { from: "Employee", to: "Team Lead", trigger: "Operational blockers, ticket escalations" },
                  { from: "Associate Coordinator", to: "Team Lead", trigger: "Unresolved client disputes, SLA breaches" },
                  { from: "Team Lead", to: "Admin", trigger: "Budget approvals, critical incidents" },
                  { from: "Client", to: "Associate Coordinator", trigger: "Service complaints, urgent requests" },
                  { from: "Partner", to: "Admin", trigger: "Commission disputes, contract changes" },
                ].map((esc, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 border border-border/30">
                    <Badge variant="outline" className="text-[10px] shrink-0">{esc.from}</Badge>
                    <span className="text-muted-foreground text-xs">→</span>
                    <Badge variant="secondary" className="text-[10px] shrink-0">{esc.to}</Badge>
                    <span className="text-[10px] text-muted-foreground ml-auto truncate">{esc.trigger}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-card-foreground">Access Levels</h4>
                {[
                  { role: "Admin", access: "Full CRUD on all modules, user management, billing, system config" },
                  { role: "Team Lead", access: "Manage jobs, engineers, scheduling, estimates, invoices, reports" },
                  { role: "Employee", access: "Jobs, dispatch tickets, projects, site surveys, timesheets, team chat" },
                  { role: "Coordinator", access: "View/update jobs, manage tickets, follow-ups, client communications" },
                  { role: "Engineer", access: "Own jobs, timesheets, availability, forms, dispatch tickets" },
                  { role: "Partner", access: "Own clients, jobs, revenue reports" },
                  { role: "Client", access: "Service requests, job tracking, estimates, invoices, history" },
                ].map((item, i) => (
                  <div key={i} className="p-2 rounded-lg bg-muted/30 border border-border/30">
                    <span className="text-xs font-medium text-card-foreground">{item.role}: </span>
                    <span className="text-[10px] text-muted-foreground">{item.access}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Assign Role Modal */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-primary" />
              Assign Role to User
            </DialogTitle>
            <DialogDescription>
              Grant a platform role to any registered member, or replace their existing roles.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="role-user-select">User *</Label>
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger id="role-user-select">
                  <SelectValue placeholder="Select a user…" />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {profiles.map((p) => (
                    <SelectItem key={p.user_id} value={p.user_id}>
                      {p.full_name || "Unnamed"}{" "}
                      {p.email ? `(${p.email})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedUserId && (userRolesMap[selectedUserId]?.length ?? 0) > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Current roles:{" "}
                  <strong className="text-foreground">
                    {userRolesMap[selectedUserId]
                      .map((r) => roleConfig[r]?.label || r)
                      .join(", ")}
                  </strong>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role-type-select">Role *</Label>
              <Select
                value={selectedRole}
                onValueChange={(v) => setSelectedRole(v as AppRole)}
              >
                <SelectTrigger id="role-type-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ALL_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {roleConfig[r].label} — {roleConfig[r].description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="flex items-start gap-2 rounded-md border border-border bg-muted/25 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-foreground block">Replace existing roles</strong>
                <span className="text-muted-foreground">
                  Remove the user's current roles before assigning{" "}
                  {roleConfig[selectedRole]?.label}. Leave unchecked to add as an additional role.
                </span>
              </span>
            </label>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAssignOpen(false)}
              disabled={assignRoleMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => assignRoleMutation.mutate()}
              disabled={!selectedUserId || assignRoleMutation.isPending}
              className="gap-1.5"
            >
              {assignRoleMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              Save Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default OrgStructure;