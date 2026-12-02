"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const UPDATE_EVENT = "nurse-academy:avatar-updated";
const MAX_AVATAR_LENGTH = 350_000;

function storageKey(userId: string) {
  return `nurse-academy:avatar:v1:${userId}`;
}

export function saveLocalAccountAvatar(userId: string, dataUrl: string) {
  if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(dataUrl) || dataUrl.length > MAX_AVATAR_LENGTH) {
    throw new Error("Unsupported or oversized avatar image.");
  }
  window.localStorage.setItem(storageKey(userId), dataUrl);
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { userId } }));
}

export function removeLocalAccountAvatar(userId: string) {
  window.localStorage.removeItem(storageKey(userId));
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: { userId } }));
}

/** Whether this browser currently holds a local photo for the user. */
export function hasLocalAccountAvatar(userId: string): boolean {
  try {
    const stored = window.localStorage.getItem(storageKey(userId));
    return Boolean(stored && stored.length <= MAX_AVATAR_LENGTH && /^data:image\/(?:png|jpeg|webp);base64,/i.test(stored));
  } catch {
    return false;
  }
}

export function AccountAvatar({ userId, name, className = "" }: { userId: string; name: string; className?: string }) {
  const [image, setImage] = useState<string | null>(null);
  const fallback = name.trim().slice(0, 1).toLocaleUpperCase();

  useEffect(() => {
    const load = () => {
      try {
        const stored = window.localStorage.getItem(storageKey(userId));
        setImage(stored && stored.length <= MAX_AVATAR_LENGTH && /^data:image\/(?:png|jpeg|webp);base64,/i.test(stored) ? stored : null);
      } catch {
        setImage(null);
      }
    };
    const handleCustomUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string }>).detail;
      if (detail?.userId === userId) load();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey(userId)) load();
    };
    load();
    window.addEventListener(UPDATE_EVENT, handleCustomUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(UPDATE_EVENT, handleCustomUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [userId]);

  return <span className={`account-avatar ${className}`.trim()} role="img" aria-label={name ? `Profile picture: ${name}` : "Profile picture"}>
    {image ? <Image src={image} alt="" width={96} height={96} unoptimized /> : fallback || "N"}
  </span>;
}
