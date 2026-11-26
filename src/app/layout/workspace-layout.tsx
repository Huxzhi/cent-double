import type { ReactNode, Ref } from "react";
import "./workspace-layout.css";

interface Props {
  mainRef?: Ref<HTMLElement>;
  contained?: boolean;
  navigation: ReactNode;
  children: ReactNode;
}

export function WorkspaceLayout({ mainRef, contained = false, navigation, children }: Props) {
  return (
    <div className="workspace">
      {navigation}
      <main ref={mainRef} className="workspace-main" data-contained={contained || undefined}>
        <div className="workspace-content">{children}</div>
      </main>
    </div>
  );
}
