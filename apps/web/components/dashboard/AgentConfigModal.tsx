"use client";

import { Button, Input } from "glisse";
import { Modal } from "../ui/Modal";
import { useEffect, useState } from "react";
import { CHAT_BACKGROUNDS, type ChatBackground } from "./chatBackgrounds";
import { SnowField } from "./SnowField";
import { FezAvatar, MASCOTS, type Mascot } from "./FaizAvatar";

export type AgentConfig = {
  name: string;
  mascot: Mascot;
  background: ChatBackground;
};

type AgentConfigModalProps = {
  isOpen: boolean;
  onClose: () => void;
  config: AgentConfig;
  onSave: (config: AgentConfig) => void;
};

const MASCOT_IDS = Object.keys(MASCOTS) as Mascot[];
const BACKGROUND_IDS = Object.keys(CHAT_BACKGROUNDS) as ChatBackground[];

export function AgentConfigModal({ isOpen, onClose, config, onSave }: AgentConfigModalProps): JSX.Element {
  const [name, setName] = useState(config.name);
  const [mascot, setMascot] = useState<Mascot>(config.mascot);
  const [background, setBackground] = useState<ChatBackground>(config.background);

  // Each time it opens, start from what's saved.
  useEffect(() => {
    if (!isOpen) return;
    setName(config.name);
    setMascot(config.mascot);
    setBackground(config.background);
  }, [config, isOpen]);

  const displayName = name.trim() || "Fez";

  const handleSave = () => {
    onSave({ name: displayName, mascot, background });
    onClose();
  };

  return (
    <Modal
      className="agent-config"
      action={
        <Button onClick={handleSave} size="md" variant="filled">
          Save
        </Button>
      }
      onClose={onClose}
      open={isOpen}
      title="Customize your chat"
    >
      {/* Live preview: the chosen face on the chosen background. */}
      <div className="agent-config__preview" data-chat-bg={background}>
        {background === "snow" ? (
          <SnowField className="agent-config__snow" density={60} landsOn=".agent-config__preview-name" />
        ) : null}
        <FezAvatar mascot={mascot} size={64} />
        <span className="agent-config__preview-name">{displayName}</span>
      </div>

      <section className="agent-config__group">
        <h3 className="agent-config__label">Name</h3>
        <Input aria-label="Name" onValueChange={setName} placeholder="Fez" value={name} />
      </section>

      <section className="agent-config__group">
        <h3 className="agent-config__label" id="agent-config-mascot">
          Avatar
        </h3>
        <div aria-labelledby="agent-config-mascot" className="agent-config__mascots" role="radiogroup">
          {MASCOT_IDS.map((id) => (
            <button
              aria-checked={mascot === id}
              className="agent-config__option"
              key={id}
              onClick={() => setMascot(id)}
              role="radio"
              type="button"
            >
              <FezAvatar mascot={id} size={56} />
              <span>{MASCOTS[id].label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="agent-config__group">
        <h3 className="agent-config__label" id="agent-config-bg">
          Background
        </h3>
        <div aria-labelledby="agent-config-bg" className="agent-config__backgrounds" role="radiogroup">
          {BACKGROUND_IDS.map((id) => (
            <button
              aria-checked={background === id}
              className="agent-config__option"
              key={id}
              onClick={() => setBackground(id)}
              role="radio"
              type="button"
            >
              <span aria-hidden="true" className="agent-config__swatch" data-chat-bg={id}>
                <i className="agent-config__swatch-in" />
                <i className="agent-config__swatch-out" />
              </span>
              <span>{CHAT_BACKGROUNDS[id]}</span>
            </button>
          ))}
        </div>
      </section>
    </Modal>
  );
}
