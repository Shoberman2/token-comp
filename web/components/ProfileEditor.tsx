"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, Loader2, X } from "lucide-react";
import { Avatar } from "./Avatar";
import { ModelSelect } from "./ModelSelect";
import { openInvite } from "./InviteDialog";
import { BlockedPeople, DeleteAccount } from "./AccountSafety";
import { compact } from "@/lib/format";
import { BASE_MODELS } from "@/lib/models";
import { createClient, isBrowserSupabaseConfigured } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

function cleanHandle(value: string) {
  return value.replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase().slice(0, 24);
}

export function ProfileEditor({ insights }: { insights?: React.ReactNode }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editor = useRef<HTMLDialogElement>(null);

  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [company, setCompany] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [defaultModel, setDefaultModel] = useState(BASE_MODELS[0]);

  const configured = isBrowserSupabaseConfigured();

  useEffect(() => {
    let alive = true;
    fetch("/api/profile")
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not load profile.");
        return res.json();
      })
      .then((data) => {
        if (!alive) return;
        if (!data?.profile) {
          setNeedsAuth(data?.requiresAuth !== false);
          return;
        }
        const next = data.profile as Profile;
        setProfile(next);
        setHandle(next.handle);
        setDisplayName(next.displayName);
        setCompany(next.company ?? "");
        setBio(next.bio ?? "");
        setWebsite(next.website ?? "");
        setAvatarUrl(next.avatarUrl ?? "");
        setDefaultModel(next.defaultModel ?? BASE_MODELS[0]);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load profile."))
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  async function uploadAvatar(file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile image is too large (max 5MB).");
      return;
    }
    setUploading(true);
    setError(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Sign in before uploading a profile picture.");

      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${user.id}/avatar.${ext}`;
      const { data, error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, {
          upsert: true,
          contentType: file.type || "image/jpeg",
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage.from("avatars").getPublicUrl(data.path);
      setAvatarUrl(`${publicData.publicUrl}?v=${Date.now()}`);
      openEditor(); // the new picture is saved with the rest of the profile
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not upload image.");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          handle,
          displayName,
          company,
          avatarUrl,
          bio,
          website,
          defaultModel,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save profile.");
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  function openEditor() {
    if (!editor.current?.open) editor.current?.showModal();
    editor.current?.querySelector<HTMLElement>("#edit-title")?.focus();
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login?mode=sign-in";
  }

  if (!configured) {
    return (
      <div className="reading flex flex-col gap-3 rounded-[24px] bg-panel-2 p-6 text-[16px] text-fog">
        <h1 className="font-display text-2xl font-bold text-bone">Supabase setup needed</h1>
        <p>Add the public Supabase URL and publishable key, then run the included migration.</p>
      </div>
    );
  }

  if (loading) return <div className="h-64 animate-pulse rounded-[28px] bg-panel-2" />;

  if (needsAuth) {
    return (
      <div className="reading flex flex-col items-start gap-4 rounded-[24px] bg-panel-2 p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold">Sign in to edit your profile</h1>
        <p className="text-[16px] text-fog">Accounts are backed by Supabase Auth, so your posts and profile stay tied to you.</p>
        <Link href="/login?next=/profile" className="btn btn-primary btn-md">
          Sign in or create account
        </Link>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="reading space-y-4">
        <p className="rounded-[24px] bg-panel-2 p-6 text-[16px] text-fog">{error || "Could not load profile."}</p>
        {!error && <DeleteAccount />}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-12 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-16 xl:grid-cols-[320px_minmax(0,1fr)]">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(event) => uploadAvatar(event.target.files?.[0] ?? null)}
      />

      <aside className="flex flex-col gap-6 lg:sticky lg:top-28">
        <div className="flex items-center gap-5 lg:flex-col lg:items-start">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative shrink-0 rounded-full"
            aria-label="Upload profile picture"
          >
            <Avatar name={displayName || handle} handle={handle} src={avatarUrl} size={112} className="hidden lg:grid" />
            <Avatar name={displayName || handle} handle={handle} src={avatarUrl} size={80} className="lg:hidden" />
            <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full bg-bone text-ink shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)]">
              {uploading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
            </span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-[30px] font-bold leading-tight tracking-[-0.03em] lg:text-[34px]">
              {profile.displayName || profile.handle}
            </h1>
            <p className="truncate text-[16px] text-fog">
              @{profile.handle}
              {profile.company ? <span> · {profile.company}</span> : null}
            </p>
          </div>
        </div>

        {profile.bio ? <p className="text-[16px] leading-relaxed text-fog">{profile.bio}</p> : null}

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[16px] text-fog">
          <span>
            <strong className="font-semibold text-bone tabular">{profile.followers}</strong> follower
            {profile.followers === 1 ? "" : "s"}
          </span>
          <span>
            <strong className="font-semibold text-bone tabular">{profile.following}</strong> following
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => openInvite()} className="btn btn-primary btn-md">
            Invite friends
          </button>
          <button type="button" onClick={openEditor} className="btn btn-soft btn-md">
            Edit profile
          </button>
          <Link href={`/u/${profile.handle}`} className="btn btn-quiet btn-md px-3">
            See what others see
          </Link>
        </div>
        {error ? (
          <p role="alert" className="rounded-2xl bg-panel-2 px-4 py-3 text-[15px] text-bone">
            {error}
          </p>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-col gap-14">
        <section className="grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4" aria-label="Totals">
          <Stat label="Day streak" value={profile.streak} />
          <Stat label="Tokens burned" value={profile.totalTokens} />
          <Stat label="Best day" value={profile.bestDayTokens} />
          <Stat label="Burns" value={profile.posts} />
        </section>

        {insights}

        <section className="flex flex-col gap-5" aria-labelledby="account-title">
          <h2 id="account-title" className="font-display text-2xl font-bold tracking-tight">
            Account
          </h2>
          <button type="button" onClick={signOut} className="btn btn-soft btn-md w-fit">
            Sign out
          </button>
          <BlockedPeople />
          <DeleteAccount />
        </section>
      </div>

      <dialog
        ref={editor}
        aria-labelledby="edit-title"
        onClick={(event) => {
          if (event.target === editor.current) editor.current?.close();
        }}
        className="sheet bg-ink text-bone"
      >
        <form
          className="flex flex-col gap-5 p-6 sm:p-8"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <h2 id="edit-title" tabIndex={-1} className="font-display text-[28px] font-bold leading-tight tracking-[-0.03em] outline-none">
              Edit Profile
            </h2>
            <button
              type="button"
              onClick={() => editor.current?.close()}
              aria-label="Close"
              className="btn btn-soft btn-round -mr-1 -mt-1 shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Handle">
              <div className="field flex items-center gap-1 px-4">
                <span className="text-fog">@</span>
                <input
                  value={handle}
                  onChange={(event) => setHandle(cleanHandle(event.target.value))}
                  className="h-full w-full bg-transparent text-[16px] text-bone outline-none"
                />
              </div>
            </Field>
            <Field label="Display name">
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="field" />
            </Field>
            <Field label="Company">
              <input value={company} onChange={(event) => setCompany(event.target.value)} className="field" />
            </Field>
            <Field label="Website">
              <input value={website} onChange={(event) => setWebsite(event.target.value)} className="field" />
            </Field>
          </div>

          <Field label="Bio">
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value.slice(0, 220))}
              rows={3}
              className="field h-auto resize-none py-3"
            />
          </Field>

          <Field label="Default model">
            <ModelSelect value={defaultModel} onChange={setDefaultModel} />
          </Field>

          {error ? (
            <p role="alert" className="rounded-2xl bg-panel-2 px-4 py-3 text-[15px] text-bone">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={saving || handle.length < 3 || !displayName.trim()} className="btn btn-primary btn-lg w-full">
            {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            Save profile
          </button>
        </form>
      </dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[15px] font-medium text-fog">{label}</span>
      {children}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="font-display text-[34px] font-bold leading-none tracking-[-0.03em] tabular md:text-[40px]">{compact(value)}</div>
      <div className="text-[15px] text-fog">{label}</div>
    </div>
  );
}
