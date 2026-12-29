"use client";

import { createJiggicon, type JiggiconData, type JiggiconProps } from "jiggicons-react";

type Props = Omit<JiggiconProps, "variant" | "sound">;
export type Icon = (props: Props) => React.JSX.Element;

export function glass(data: JiggiconData): Icon {
  const Original = createJiggicon(data);
  return function GlassIcon(props: Props) {
    return <Original {...props} variant="glass" />;
  };
}
