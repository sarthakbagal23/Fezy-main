import type { CSSProperties, ReactNode } from "react";

/**
 * A small page-shaped file icon with a coloured format tag, for files in
 * chat (attachments, briefs). Decorative: pair it with the file's name.
 */

export type FileFormat =
  | "doc"
  | "pdf"
  | "md"
  | "txt"
  | "csv"
  | "xlsx"
  | "pptx"
  | "zip"
  | "code"
  | "json"
  | "img"
  | "video"
  | "audio";

const BANNER: Record<FileFormat, string> = {
  doc: "#3b82f6",
  pdf: "#ef4444",
  md: "#525252",
  txt: "#6b7280",
  csv: "#0f766e",
  xlsx: "#059669",
  pptx: "#f97316",
  zip: "#a855f7",
  code: "#ea580c",
  json: "#eab308",
  img: "#ec4899",
  video: "#15803d",
  audio: "#7c3aed"
};

const EXT: Array<[RegExp, FileFormat]> = [
  [/\.(mp4|mov|m4v|webm|mkv|avi)$/i, "video"],
  [/\.(png|jpe?g|gif|webp|avif|heic)$/i, "img"],
  [/\.(mp3|wav|m4a|aac|ogg|flac)$/i, "audio"],
  [/\.pdf$/i, "pdf"],
  [/\.mdx?$/i, "md"],
  [/\.txt$/i, "txt"],
  [/\.csv$/i, "csv"],
  [/\.xlsx?$/i, "xlsx"],
  [/\.pptx?$/i, "pptx"],
  [/\.(zip|rar|tar|gz)$/i, "zip"],
  [/\.json$/i, "json"],
  [/\.(js|jsx|ts|tsx|html|css|py)$/i, "code"]
];

/** Best guess at a file's format from its MIME type and name. */
export function fileFormat(file: { name: string; type?: string }): FileFormat {
  if (file.type?.startsWith("video/")) return "video";
  if (file.type?.startsWith("image/")) return "img";
  if (file.type?.startsWith("audio/")) return "audio";
  return EXT.find(([re]) => re.test(file.name))?.[1] ?? "doc";
}

/** "1.4 GB", "820 MB", "12 KB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

const line = (width: string, strong = false): JSX.Element => (
  <i className={`file-card__line${strong ? " file-card__line--strong" : ""}`} style={{ width }} />
);

function Placeholder({ format }: { format: FileFormat }): ReactNode {
  if (format === "video" || format === "img" || format === "audio") {
    return (
      <>
        <span className="file-card__media">
          {format === "video" ? <i className="file-card__play" /> : null}
          {format === "img" ? <i className="file-card__sun" /> : null}
          {format === "audio" ? <i className="file-card__wave" /> : null}
        </span>
        {line("40%", true)}
        {line("75%")}
      </>
    );
  }
  return (
    <>
      {line("50%", true)}
      {line("75%")}
      {line("62%")}
      {line("70%")}
      {line("45%")}
    </>
  );
}

export function FileCard({ format, size = "md" }: { format: FileFormat; size?: "sm" | "md" }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`file-card file-card--${size}`}
      style={{ "--file-card-banner": BANNER[format] } as CSSProperties}
    >
      <span className="file-card__page">
        <Placeholder format={format} />
      </span>
      <span className="file-card__banner">{format}</span>
    </span>
  );
}
