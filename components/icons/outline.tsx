"use client";

import { createJiggicon, type JiggiconData, type JiggiconProps } from "jiggicons-react";

type Props = Omit<JiggiconProps, "variant" | "sound">;
export type Icon = (props: Props) => React.JSX.Element;

export function outline(data: JiggiconData): Icon {
  const Original = createJiggicon(data);
  return function OutlineIcon(props: Props) {
    return <Original {...props} variant="outline" />;
  };
}
