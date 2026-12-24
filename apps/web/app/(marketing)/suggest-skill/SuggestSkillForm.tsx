"use client";

import { Button, Spinner } from "glisse";
import { useState, type FormEvent } from "react";

type Phase = "idle" | "loading" | "success" | "error";

export function SuggestSkillForm(): JSX.Element {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPhase("loading");
    setErrorMsg(null);

    try {
      const res = await fetch("/api/suggest-skill", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() })
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error ?? "Something went wrong. Please try again.");
        setPhase("error");
        return;
      }

      setPhase("success");
      setName("");
      setDescription("");
    } catch {
      setErrorMsg("Could not reach the server. Check your connection.");
      setPhase("error");
    }
  }

  if (phase === "success") {
    return (
      <div className="suggest-success" role="status">
        <div className="suggest-success__icon" aria-hidden="true">✓</div>
        <h3 className="suggest-success__title">Suggestion submitted</h3>
        <p className="suggest-success__body">
          Thanks — I read every one of these. If your idea fits, it'll get built.
        </p>
        <Button className="suggest-success__reset" type="button" onClick={() => setPhase("idle")}>
          Submit another
        </Button>
      </div>
    );
  }

  const isLoading = phase === "loading";

  return (
    <form className="suggest-form" onSubmit={(e) => void handleSubmit(e)}>
      <div className="suggest-form__field">
        <label className="suggest-form__label" htmlFor="skill-name">
          Skill name
        </label>
        <input
          className="suggest-form__input"
          disabled={isLoading}
          id="skill-name"
          maxLength={100}
          placeholder="e.g. Slack Notifier"
          required
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="suggest-form__field">
        <label className="suggest-form__label" htmlFor="skill-description">
          What should it do?
        </label>
        <textarea
          className="suggest-form__textarea"
          disabled={isLoading}
          id="skill-description"
          maxLength={1000}
          placeholder="Describe what the skill would do and why it would be useful..."
          required
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <p className="suggest-form__hint">
          {description.length > 0 ? `${description.length} / 1000` : "Up to 1000 characters"}
        </p>
      </div>

      {phase === "error" && errorMsg ? (
        <p className="suggest-form__error" role="alert">{errorMsg}</p>
      ) : null}

      <Button
        aria-busy={isLoading || undefined}
        className="suggest-form__submit"
        disabled={isLoading || !name.trim() || !description.trim()}
        type="submit"
        variant="filled"
      >
        {isLoading ? <Spinner size="sm" aria-label="Submitting" /> : "Submit suggestion"}
      </Button>
    </form>
  );
}
