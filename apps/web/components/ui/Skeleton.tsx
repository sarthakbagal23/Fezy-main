import clsx from "clsx";

export type SkeletonProps = {
  width?: string | number;
  height?: string | number;
  className?: string;
};

export function Skeleton({ width = "100%", height = 16, className }: SkeletonProps): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={clsx("ui-skeleton", className)}
      style={{ width, height }}
    />
  );
}
