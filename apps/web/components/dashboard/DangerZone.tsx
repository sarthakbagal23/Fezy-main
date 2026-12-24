"use client";

import { AlertTriangle, LogOut, Trash2 } from "lucide-react";
import { Glass } from "glisse";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getErrorMessage, readApiError } from "../../lib/api-error";
import { Turnstile } from "../auth/Turnstile";
import { isTurnstileEnabled } from "../../lib/turnstile-config";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";

export function DangerZone(): JSX.Element {
  const router = useRouter();
  const { toast } = useToast();

  const [showDelete, setShowDelete] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const captchaRequired = isTurnstileEnabled();

  async function signOut(): Promise<void> {
    setBusy(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (e) {
      toast({ variant: "error", message: getErrorMessage(e, "Could not sign out.") });
      setBusy(false);
    }
  }

  async function deleteAccount(): Promise<void> {
    setError(null);
    setBusy(true);

    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password, confirm, captchaToken })
      });

      if (!response.ok) {
        setError(await readApiError(response, "Could not delete your account."));
        return;
      }

      // The account is gone — leave the dashboard immediately.
      window.location.href = "/";
    } catch (e) {
      setError(getErrorMessage(e, "Could not delete your account."));
    } finally {
      setBusy(false);
      setCaptchaToken(null);
      setCaptchaReset((value) => value + 1);
    }
  }

  const canDelete =
    password.length > 0 &&
    confirm === "DELETE" &&
    (!captchaRequired || Boolean(captchaToken)) &&
    !busy;

  return (
    <>
      <Glass className="danger-zone" variant="regular">
        <div className="section-heading">
          <h2>Danger zone</h2>
        </div>

        <div className="danger-row">
          <div>
            <p className="danger-row__title">Sign out</p>
            <p className="muted danger-row__desc">
              End this session on this device. Fezy keeps watching your projects.
            </p>
          </div>
          <Button disabled={busy} variant="secondary" onClick={() => void signOut()}>
            <LogOut size={14} /> Sign out
          </Button>
        </div>

        <div className="danger-row danger-row--critical">
          <div>
            <p className="danger-row__title">Delete account</p>
            <p className="muted danger-row__desc">
              Permanently deletes your account, workspaces, connections, and monitoring
              history. This cannot be undone.
            </p>
          </div>
          <Button disabled={busy} variant="danger" onClick={() => setShowDelete(true)}>
            <Trash2 size={14} /> Delete account
          </Button>
        </div>
      </Glass>

      <Modal
        open={showDelete}
        title="Delete your account?"
        onClose={() => {
            if (!busy) {
              setShowDelete(false);
              setPassword("");
              setConfirm("");
              setError(null);
              setCaptchaToken(null);
              setCaptchaReset((value) => value + 1);
            }
          }}
        >
          <div className="danger-confirm">
            <div className="danger-confirm__warning">
              <AlertTriangle size={16} />
              <span>
                This permanently removes your account and everything in it — connected
                services, task history, and updates. It cannot be undone.
              </span>
            </div>

            <label className="auth2-label" htmlFor="danger-password">
              Confirm your password
            </label>
            <input
              autoComplete="current-password"
              className="auth2-input"
              id="danger-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <label className="auth2-label" htmlFor="danger-confirm">
              Type <strong>DELETE</strong> to confirm
            </label>
            <input
              autoComplete="off"
              className="auth2-input"
              id="danger-confirm"
              placeholder="DELETE"
              type="text"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />

            {captchaRequired ? (
              <div className="danger-confirm__captcha">
                <Turnstile action="login" onTokenChange={setCaptchaToken} resetKey={captchaReset} />
              </div>
            ) : null}

            {error ? <p className="auth2-error" role="alert">{error}</p> : null}

            <div className="button-row">
              <Button
                disabled={!canDelete}
                loading={busy}
                variant="danger"
                onClick={() => void deleteAccount()}
              >
                <Trash2 size={14} /> Delete my account
              </Button>
              <Button
                disabled={busy}
                variant="ghost"
                onClick={() => {
                  setShowDelete(false);
                  setPassword("");
                  setConfirm("");
                  setError(null);
                  setCaptchaToken(null);
                  setCaptchaReset((value) => value + 1);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
      </Modal>
    </>
  );
}
