"use client";

import { KeyRound, Mic, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { readApiError } from "../../lib/api-error";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Skeleton";
import { useToast } from "../ui/Toast";

type Provider = "groq" | "fish";

type CredentialStatus = {
  configured: boolean;
  provider: Provider | null;
  updatedAt: string | null;
  maskedKey: string | null;
};

type CredentialStatuses = Record<Provider, CredentialStatus>;

const EMPTY_STATUS: CredentialStatus = {
  configured: false,
  provider: null,
  updatedAt: null,
  maskedKey: null
};

const EMPTY_STATUSES: CredentialStatuses = {
  groq: EMPTY_STATUS,
  fish: EMPTY_STATUS
};

type ProviderCopy = {
  id: Provider;
  title: string;
  idleCopy: string;
  readyCopy: string;
  modalTitle: string;
  label: string;
  placeholder: string;
  inputId: string;
  billedHint: string;
  missingError: string;
  saveError: string;
  removeError: string;
  removeLabel: string;
  removeConfirm: string;
  savedToast: string;
  removedToast: string;
};

const PROVIDERS: readonly ProviderCopy[] = [
  {
    id: "groq",
    title: "Personal Groq key",
    idleCopy: "Use your own key for your agent responses and AI content tools.",
    readyCopy: "Used for your agent responses and AI content tools.",
    modalTitle: "Add your Groq key",
    label: "Groq API key",
    placeholder: "gsk_...",
    inputId: "groq-api-key",
    billedHint: "Your Groq account is billed for usage. Fezy never shows the full key after you save it.",
    missingError: "Enter your Groq API key.",
    saveError: "Couldn't save your personal Groq key.",
    removeError: "Couldn't remove your personal Groq key.",
    removeLabel: "Remove personal Groq key",
    removeConfirm: "Remove your personal Groq key? Fezy will use its managed key when available.",
    savedToast: "Your personal Groq key is ready to use.",
    removedToast: "Your personal Groq key was removed."
  },
  {
    id: "fish",
    title: "Personal Fish Audio key",
    idleCopy: "Use your own key for reel voiceovers.",
    readyCopy: "Used for reel voiceovers.",
    modalTitle: "Add your Fish Audio key",
    label: "Fish Audio API key",
    placeholder: "sk-fish-...",
    inputId: "fish-api-key",
    billedHint: "Your Fish Audio account is billed for usage. Fezy never shows the full key after you save it.",
    missingError: "Enter your Fish Audio API key.",
    saveError: "Couldn't save your personal Fish Audio key.",
    removeError: "Couldn't remove your personal Fish Audio key.",
    removeLabel: "Remove personal Fish Audio key",
    removeConfirm: "Remove your personal Fish Audio key? Reel voiceovers will use the server key if one is set.",
    savedToast: "Your personal Fish Audio key is ready to use.",
    removedToast: "Your personal Fish Audio key was removed."
  }
];

function toStatuses(payload: unknown): CredentialStatuses {
  const next = (payload ?? {}) as Partial<CredentialStatuses>;
  return { groq: next.groq ?? EMPTY_STATUS, fish: next.fish ?? EMPTY_STATUS };
}

/** Settings rows for personal provider keys; key entry is isolated in a modal. */
export function AgentKeyPanel(): JSX.Element {
  const [statuses, setStatuses] = useState<CredentialStatuses | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadStatuses(): Promise<void> {
      try {
        const response = await fetch("/api/agent-credentials", { cache: "no-store" });
        if (!response.ok) throw new Error("Couldn't load personal AI key status.");
        const next = toStatuses(await response.json());
        if (!cancelled) setStatuses(next);
      } catch {
        // A missing or temporarily unavailable status must not masquerade as a
        // failed personal key setup. Saving/removing a key still reports real
        // action errors in context.
        if (!cancelled) setStatuses(EMPTY_STATUSES);
      }
    }

    void loadStatuses();
    return () => { cancelled = true; };
  }, []);

  if (!statuses) {
    return (
      <>
        <Skeleton height={58} width="100%" />
        <Skeleton height={58} width="100%" />
      </>
    );
  }

  return (
    <>
      {PROVIDERS.map((provider) => (
        <ProviderKeyRow
          key={provider.id}
          config={provider}
          status={statuses[provider.id]}
          onStatuses={setStatuses}
        />
      ))}
    </>
  );
}

function ProviderKeyRow({
  config,
  status,
  onStatuses
}: {
  config: ProviderCopy;
  status: CredentialStatus;
  onStatuses: (statuses: CredentialStatuses) => void;
}): JSX.Element {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [apiKey, setApiKey] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Icon = config.id === "fish" ? Mic : KeyRound;

  useEffect(() => {
    if (!showModal) return undefined;
    inputRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) closeModal();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [saving, showModal]);

  function closeModal(): void {
    setShowModal(false);
    setApiKey("");
    setError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!apiKey.trim()) {
      setError(config.missingError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/agent-credentials", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: config.id, apiKey })
      });
      if (!response.ok) throw new Error(await readApiError(response, config.saveError));
      onStatuses(toStatuses(await response.json()));
      closeModal();
      toast({ variant: "success", message: config.savedToast });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : config.saveError);
    } finally {
      setSaving(false);
    }
  }

  async function remove(): Promise<void> {
    if (!window.confirm(config.removeConfirm)) return;

    setRemoving(true);
    setError(null);
    try {
      const response = await fetch(`/api/agent-credentials?provider=${config.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response, config.removeError));
      onStatuses(toStatuses(await response.json()));
      toast({ variant: "success", message: config.removedToast });
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : config.removeError);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <article className="agent-key-row">
        <span className="agent-key-row__icon" aria-hidden="true"><Icon size={17} /></span>
        <div className="agent-key-row__copy">
          <h3>{config.title}</h3>
          <p>{status.configured ? config.readyCopy : config.idleCopy}</p>
        </div>

        {status.configured ? (
          <>
            <code className="agent-key-row__value">{status.maskedKey ?? "••••••••"}</code>
            <button
              aria-label={config.removeLabel}
              className="agent-key-row__delete"
              disabled={removing}
              title="Remove key"
              type="button"
              onClick={() => void remove()}
            >
              <Trash2 size={16} />
            </button>
          </>
        ) : (
          <Button
            className="agent-key-row__add"
            size="sm"
            variant="secondary"
            onClick={() => { setShowModal(true); setError(null); }}
          >
            Add
          </Button>
        )}
      </article>

      {error && !showModal ? <p className="agent-key-row__error" role="alert">{error}</p> : null}

      <Modal dismissible={!saving} open={showModal} onClose={closeModal} title={config.modalTitle}>
        <p className="agent-key-modal__intro">It will be verified, encrypted, and used only for your requests.</p>
        <form className="agent-key-modal__form" onSubmit={(event) => void save(event)}>
          <label className="conn-panel__label" htmlFor={config.inputId}>{config.label}</label>
          <input
            autoComplete="new-password"
            className="conn-panel__input conn-panel__input--mono"
            id={config.inputId}
            maxLength={512}
            placeholder={config.placeholder}
            ref={inputRef}
            spellCheck={false}
            type="password"
            value={apiKey}
            onChange={(event) => { setApiKey(event.target.value); setError(null); }}
          />
          <p className="agent-key-modal__hint">{config.billedHint}</p>
          {error ? <p className="agent-key-row__error" role="alert">{error}</p> : null}
          <div className="agent-key-modal__actions">
            <Button disabled={saving} size="sm" variant="ghost" onClick={closeModal}>Cancel</Button>
            <Button disabled={!apiKey.trim()} loading={saving} size="sm" type="submit">Save key</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
