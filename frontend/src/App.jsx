import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "./supabaseClient";
import AuthPanel from "./components/AuthPanel.jsx";
import ResetPasswordPanel from "./components/ResetPasswordPanel.jsx";

const emptyForm = { title: "", description: "", dueDateDate: "", dueDateTime: "" };

const mapRowToTask = (row) => ({
  id: row.id,
  title: row.title ?? "",
  description: row.description ?? "",
  dueDate: row.due_date ?? "",
  completed: Boolean(row.completed),
  createdAt: row.created_at ?? "",
});

const formatDate = (value) => {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
};

const splitDateTime = (value) => {
  if (!value) return { date: "", time: "" };
  const [datePart, timePartRaw = ""] = value.split(/[T ]/);
  if (!datePart) return { date: "", time: "" };
  const timeMatch = timePartRaw.match(/^(\d{2}:\d{2})/);
  return { date: datePart, time: timeMatch ? timeMatch[1] : "" };
};

const combineDateTime = (date, time) => {
  if (!date) return "";
  return time ? `${date} ${time}` : date;
};

export default function App() {
  const [session, setSession] = useState(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [authView, setAuthView] = useState("sign_in");

  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [status, setStatus] = useState("Sign in to manage your tasks.");
  const [loading, setLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(
      url.hash.startsWith("#") ? url.hash.slice(1) : "",
    );
    const searchParams = url.searchParams;
    const code = searchParams.get("code") || hashParams.get("code");
    const accessToken =
      searchParams.get("access_token") || hashParams.get("access_token");
    const refreshToken =
      searchParams.get("refresh_token") || hashParams.get("refresh_token");
    const type = searchParams.get("type") || hashParams.get("type");
    const errorDescription =
      searchParams.get("error_description") || hashParams.get("error_description");

    const cleanup = () => {
      const cleaned = new URL(window.location.href);
      ["code", "type", "error", "error_description", "access_token", "refresh_token"]
        .forEach((param) => {
          cleaned.searchParams.delete(param);
        });
      cleaned.hash = "";
      window.history.replaceState({}, document.title, cleaned.toString());
    };

    if (errorDescription) {
      setStatus(`Auth redirect error: ${errorDescription}`);
      cleanup();
      return;
    }

    if (code) {
      setStatus("Completing email verification...");
      supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
        if (error) {
          setStatus(`Verification failed: ${error.message}`);
          return;
        }
        if (type === "recovery") {
          setPasswordRecovery(true);
        }
        cleanup();
        setStatus("Email link verified. You are now signed in.");
      });
      return;
    }

    if (accessToken && refreshToken) {
      setStatus("Completing email verification...");
      supabase.auth
        .setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })
        .then(({ error }) => {
          if (error) {
            setStatus(`Verification failed: ${error.message}`);
            return;
          }
          if (type === "recovery") {
            setPasswordRecovery(true);
          }
          cleanup();
          setStatus("Email link verified. You are now signed in.");
        });
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (!data.session) {
        setStatus("Sign in to manage your tasks.");
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (event === "PASSWORD_RECOVERY") {
        setPasswordRecovery(true);
      } else if (event === "USER_UPDATED") {
        setPasswordRecovery(false);
        setSession(currentSession);
      } else {
        setPasswordRecovery(false);
        setSession(currentSession);
      }
      if (!currentSession) {
        setTasks([]);
        setStatus("Signed out. Please authenticate to see your tasks.");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  const loadTasks = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) {
      setStatus(`Unable to load tasks: ${error.message}`);
    } else {
      setTasks((data ?? []).map(mapRowToTask));
      setStatus("Tasks synced with Supabase.");
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    if (userId) {
      loadTasks();
    } else {
      setTasks([]);
    }
  }, [userId, loadTasks]);

  const handleError = (action, error) => {
    console.error(action, error);
    setStatus(`${action} failed: ${error.message}`);
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const validateTitle = (title) => {
    if (!title.trim()) {
      throw new Error("Title is required.");
    }
  };

  const addTask = async () => {
    if (!userId) {
      setStatus("You must be signed in to add tasks.");
      return;
    }
    const dueDateValue = combineDateTime(form.dueDateDate, form.dueDateTime);
    try {
      validateTitle(form.title);
    } catch (error) {
      setStatus(error.message);
      return;
    }
    setIsMutating(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      due_date: dueDateValue || null,
      completed: false,
      user_id: userId,
    };
    const { data, error } = await supabase
      .from("tasks")
      .insert(payload)
      .select()
      .single();
    setIsMutating(false);
    if (error) {
      handleError("Add task", error);
    } else {
      setTasks((prev) => [...prev, mapRowToTask(data)]);
      setStatus(`Added "${data.title}".`);
      resetForm();
    }
  };

  const updateTask = async () => {
    if (!userId) {
      setStatus("You must be signed in to update tasks.");
      return;
    }
    if (editingId == null) {
      setStatus("Select a task to update.");
      return;
    }
    try {
      validateTitle(form.title);
    } catch (error) {
      setStatus(error.message);
      return;
    }
    const dueDateValue = combineDateTime(form.dueDateDate, form.dueDateTime);
    setIsMutating(true);
    const { data, error } = await supabase
      .from("tasks")
      .update({
        title: form.title.trim(),
        description: form.description.trim(),
        due_date: dueDateValue || null,
      })
      .eq("id", editingId)
      .select()
      .single();
    setIsMutating(false);
    if (error) {
      handleError("Update task", error);
    } else {
      setTasks((prev) =>
        prev.map((task) => (task.id === editingId ? mapRowToTask(data) : task)),
      );
      setStatus("Task updated.");
    }
  };

  const deleteTask = async () => {
    if (!userId) {
      setStatus("You must be signed in to delete tasks.");
      return;
    }
    if (editingId == null) {
      setStatus("Select a task to delete.");
      return;
    }
    setIsMutating(true);
    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", editingId)
      .eq("user_id", userId);
    setIsMutating(false);
    if (error) {
      handleError("Delete task", error);
    } else {
      setTasks((prev) => prev.filter((task) => task.id !== editingId));
      setStatus("Task deleted.");
      resetForm();
    }
  };

  const updateCompletion = async (taskId, completed) => {
    if (!userId) {
      setStatus("You must be signed in to update tasks.");
      return;
    }
    setIsMutating(true);
    const { data, error } = await supabase
      .from("tasks")
      .update({ completed })
      .eq("id", taskId)
      .eq("user_id", userId)
      .select()
      .single();
    setIsMutating(false);
    if (error) {
      handleError("Update completion", error);
    } else {
      setTasks((prev) =>
        prev.map((task) => (task.id === taskId ? mapRowToTask(data) : task)),
      );
      setStatus(`Task marked ${completed ? "complete" : "incomplete"}.`);
    }
  };

  const toggleCompletion = (taskId) => {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    updateCompletion(taskId, !task.completed);
  };

  const purgeCompleted = async () => {
    if (!userId) {
      setStatus("You must be signed in to purge tasks.");
      return;
    }
    const completedIds = tasks.filter((task) => task.completed).map((t) => t.id);
    if (!completedIds.length) {
      setStatus("No completed tasks to purge.");
      return;
    }
    setIsMutating(true);
    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("user_id", userId)
      .in("id", completedIds);
    setIsMutating(false);
    if (error) {
      handleError("Purge completed", error);
    } else {
      setTasks((prev) => prev.filter((task) => !task.completed));
      setStatus(`Removed ${completedIds.length} completed task(s).`);
      if (editingId && completedIds.includes(editingId)) {
        resetForm();
      }
    }
  };

  const onSelectTask = (task) => {
    setEditingId(task.id);
    const { date, time } = splitDateTime(task.dueDate);
    setForm({
      title: task.title,
      description: task.description,
      dueDateDate: date,
      dueDateTime: time,
    });
    setStatus(`Selected "${task.title}".`);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setAuthView("sign_in");
  };

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((task) => {
        if (filter === "pending") return !task.completed;
        if (filter === "completed") return task.completed;
        return true;
      })
      .filter((task) => {
        if (!search.trim()) return true;
        const term = search.trim().toLowerCase();
        return (
          task.title.toLowerCase().includes(term) ||
          task.description.toLowerCase().includes(term)
        );
      });
  }, [tasks, filter, search]);

  const stats = useMemo(() => {
    const completed = tasks.filter((task) => task.completed).length;
    return {
      total: tasks.length,
      completed,
      pending: tasks.length - completed,
    };
  }, [tasks]);

  if (passwordRecovery) {
    return (
      <ResetPasswordPanel
        onComplete={() => {
          setPasswordRecovery(false);
          setAuthView("sign_in");
        }}
      />
    );
  }

  if (!session) {
    return (
      <AuthPanel
        view={authView}
        setView={setAuthView}
        onCodeVerified={() => setPasswordRecovery(true)}
      />
    );
  }

  const profileName =
    session?.user?.user_metadata?.full_name ||
    (session?.user?.user_metadata?.first_name
      ? `${session.user.user_metadata.first_name}${
          session.user.user_metadata.last_name
            ? ` ${session.user.user_metadata.last_name}`
            : ""
        }`
      : session?.user?.email);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-slate-50">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:py-12 space-y-8">
        <motion.header
          className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div>
            <p className="text-sm uppercase tracking-widest text-slate-400 mb-2">
              FocusFlow
            </p>
            <h1 className="text-3xl font-semibold text-white sm:text-4xl">
              Hi {profileName}, let’s plan your day
            </h1>
            <p className="text-slate-400 mt-2">
              Add tasks, update progress, and stay on top of what matters.
            </p>
          </div>
          <div className="flex gap-2 rounded-full bg-white/10 p-2 backdrop-blur">
            {["all", "pending", "completed"].map((option) => (
              <button
                key={option}
                onClick={() => setFilter(option)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition ${
                  filter === option
                    ? "bg-white text-slate-900 shadow-glow"
                    : "text-white/70 hover:text-white"
                }`}
              >
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </motion.header>

        <motion.div
          className="flex flex-wrap gap-3"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="Search tasks..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder:text-slate-400 focus:border-electric focus:outline-none focus:ring-2 focus:ring-electric/30"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-secondary"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
            <button
              className="btn-secondary"
              onClick={purgeCompleted}
              disabled={isMutating}
            >
              Purge done
            </button>
            <button
              className="btn-secondary"
              onClick={loadTasks}
              disabled={loading}
            >
              Refresh
            </button>
            <button className="btn-primary" onClick={handleSignOut}>
              Sign out
            </button>
          </div>
        </motion.div>

        <motion.div
          className="grid gap-6 lg:grid-cols-2"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <motion.section
            layout
            className="glass rounded-3xl p-6 text-slate-800 bg-white/80"
          >
            <h2 className="text-xl font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-electric" />
              Tasks
            </h2>
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {loading ? (
                <div className="text-center text-sm text-slate-500 py-6">
                  Loading tasks from Supabase...
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="text-center text-sm text-slate-500 py-6">
                  No tasks found. Create one to get started!
                </div>
              ) : (
                filteredTasks.map((task) => (
                  <motion.article
                    key={task.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border px-4 py-3 transition cursor-pointer ${
                      editingId === task.id
                        ? "border-electric bg-electric/10"
                        : "border-slate-200 bg-white shadow-sm hover:shadow-md"
                    }`}
                    onClick={() => onSelectTask(task)}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        className={`flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold ${
                          task.completed
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-500"
                            : "border-slate-200 text-slate-400"
                        }`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleCompletion(task.id);
                        }}
                        disabled={isMutating}
                      >
                        {task.completed ? "✓" : ""}
                      </button>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-semibold text-slate-900">
                            {task.title}
                          </h3>
                          <span
                            className={`text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                              task.completed
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {task.completed ? "Done" : "Pending"}
                          </span>
                        </div>
                        {task.description ? (
                          <p className="text-sm text-slate-500 mt-1">
                            {task.description}
                          </p>
                        ) : null}
                        {task.dueDate ? (
                          <p className="text-xs text-slate-400 mt-2">
                            Due {formatDate(task.dueDate)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </motion.article>
                ))
              )}
            </div>
          </motion.section>

          <motion.section
            layout
            className="glass rounded-3xl p-6 bg-white/80 text-slate-900 flex flex-col gap-6"
          >
            <div>
              <h2 className="text-xl font-semibold">Task details</h2>
              <p className="text-sm text-slate-500">
                {status}
              </p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Title
                </label>
                <input
                  id="title"
                  value={form.title}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      title: event.target.value,
                    }))
                  }
                  placeholder="e.g. Draft design presentation"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-electric focus:ring-2 focus:ring-electric/30"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Due date
                </label>
                <input
                  id="due"
                  type="date"
                  value={form.dueDateDate}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      dueDateDate: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-electric focus:ring-2 focus:ring-electric/30"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Time (optional)
                </label>
                <input
                  id="due-time"
                  type="time"
                  value={form.dueDateTime}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      dueDateTime: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-electric focus:ring-2 focus:ring-electric/30"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">
                  Description
                </label>
                <textarea
                  id="description"
                  value={form.description}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Add a short note to remember the context..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-electric focus:ring-2 focus:ring-electric/30 min-h-[140px]"
                />
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                className="btn-primary"
                onClick={addTask}
                disabled={isMutating}
              >
                Add task
              </button>
              <button
                className="btn-secondary"
                onClick={updateTask}
                disabled={editingId == null || isMutating}
              >
                Update task
              </button>
              <button
                className="btn-accent"
                onClick={deleteTask}
                disabled={editingId == null || isMutating}
              >
                Delete task
              </button>
              <button className="btn-secondary" onClick={resetForm}>
                Clear form
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  if (editingId == null) {
                    setStatus("Select a task to toggle.");
                    return;
                  }
                  updateCompletion(editingId, true);
                }}
                disabled={editingId == null || isMutating}
              >
                Mark complete
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  if (editingId == null) {
                    setStatus("Select a task to toggle.");
                    return;
                  }
                  updateCompletion(editingId, false);
                }}
                disabled={editingId == null || isMutating}
              >
                Mark incomplete
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                Total: {stats.total}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-amber-700">
                Pending: {stats.pending}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-emerald-700">
                Completed: {stats.completed}
              </span>
            </div>
          </motion.section>
        </motion.div>
      </div>
    </div>
  );
}
