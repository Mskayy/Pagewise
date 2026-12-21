/// <reference path="../../node_modules/@arclux/arc-ui/types/react-jsx.d.ts" />
import type React from "react";

declare global {
  namespace JSX {
    interface IntrinsicElements extends React.JSX.IntrinsicElements {}
  }
}
