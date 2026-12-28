"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { Avatar } from "../Avatar";
import { ModelSelect } from "../ModelSelect";
import { Popup } from "./Popup";
import { BASE_MODELS } from "@/lib/models";
import { loadClient } from "@/lib/supabase/on-demand";
import type { Account } from "@/lib/types";

const OPEN = "atm-edit-profile";

/** Opens the profile form from anywhere in the portal. */
export function openEditProfile() {
  window.dispatchEvent(new Event(OPEN));
}

function cleanHandle(value: string) {
  return value.replace(/^@+/, "").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase().slice(0, 24);
}

type Saved = Pick<Account, "handle" | "displayName" | "company" | "bio" | "website" | "avatarUrl" | "defaultModel">;

/** Your name, picture and what others read about you, as saved right now: saving writes all of it. */
export function EditProfile() {
  const popup = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setSaved(null);
    setFailed(false);
    const res = await fetch("/api/profile").catch(() => null);
    const profile: Saved | null = res?.ok ? ((await res.json().catch(() => null))?.profile ?? null) : null;
    if (request !== latest.current) return;
    setSaved(profile);
    setFailed(!profile);
  }, []);

  useEffect(() => {
    function open() {
      popup.current?.showModal();
      void load();
    }
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, [load]);

  return (
    <Popup ref={popup} title="Edit Profile">
      {saved ? (
        <ProfileForm me={saved} />
      ) : failed ? (
        <div role="alert" className="flex flex-col items-start gap-4 text-[16px] text-fog">
          Your profile couldn&apos;t be loaded.
          <button type="button" onClick={load} className="btn btn-soft btn-md">
            Try again
          </button>
        </div>
      ) : (
        <div className="h-64 animate-pulse rounded-[20px] bg-panel-2" aria-busy aria-label="Loading your profile" />
      )}
    </Popup>
  );
}

function ProfileForm({ me }: { me: Saved }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handle, setHandle] = useState(me.handle);
  const [displayName, setDisplayName] = useState(me.displayName);
  const [company, setCompany] = useState(me.company ?? "");
  const [bio, setBio] = useState(me.bio ?? "");
  const [website, setWebsite] = useState(me.website ?? "");
  const [avatarUrl, setAvatarUrl] = useState(me.avatarUrl ?? "");
  const [defaultModel, setDefaultModel] = useState(me.defaultModel ?? BASE_MODELS[0]);

  async function uploadAvatar(file: File | null) {
    if (!file || uploading) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile image is too large (max 5MB).");
      return;
    }
    setUploading(true);
    setError(null);

    try {
      const supabase = await loadClient();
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
      // Your own page moves with your handle.
      if (window.location.pathname === `/u/${me.handle}`) window.location.assign(`/u/${handle}`);
      else window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(event) => uploadAvatar(event.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="relative w-fit rounded-full"
        aria-label="Upload profile picture"
      >
        <Avatar name={displayName || handle} handle={handle} src={avatarUrl} size={88} />
        <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full bg-bone text-ink shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)]">
          {uploading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
        </span>
      </button>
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

      <button type="submit" disabled={saving || uploading || handle.length < 3 || !displayName.trim()} className="btn btn-primary btn-lg w-full">
        {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
        Save profile
      </button>
    </form>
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
