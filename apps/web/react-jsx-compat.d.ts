import type * as React from "react";

// React 19 keeps JSX types under React.JSX. Muse's existing components use the
// long-standing global JSX.Element annotation, so retain that compatibility
// alias while the codebase is incrementally modernized.
declare global {
  namespace JSX {
    type Element = React.ReactElement;
    interface IntrinsicElements extends React.JSX.IntrinsicElements {}
  }
}

export {};
