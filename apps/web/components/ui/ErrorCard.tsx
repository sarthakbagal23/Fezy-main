import { AlertCircle } from "lucide-react";
import { Button } from "./Button";
import { Card } from "./Card";

export type ErrorCardProps = {
  title?: string;
  message: string;
  onRetry?: () => void;
};

export function ErrorCard({
  title = "Something went wrong",
  message,
  onRetry
}: ErrorCardProps): JSX.Element {
  return (
    <Card className="ui-error-card" padding="md">
      <div className="ui-error-card__content">
        <AlertCircle aria-hidden="true" className="ui-error-card__icon" size={22} />
        <div>
          <h2 className="ui-error-card__title">{title}</h2>
          <p className="ui-error-card__message">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </Card>
  );
}
