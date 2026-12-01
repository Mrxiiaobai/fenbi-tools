import * as React from "react";
import { Routes, Route, HashRouter } from "react-router-dom";
import { Home } from "./pages/Index";
import { History } from "./pages/History";
import { Detail } from "./pages/Detail";
import { SydwmsDetail } from "./pages/SydwmsDetail";
import { Answer } from "./pages/Answer";
import { Errors } from "./pages/Errors";
import { ErrorsDetail } from "./pages/ErrorsDetail";
import { Papers } from "./pages/Papers";
import { Leaderboard } from "./pages/Leaderboard";
import { SettingProvider } from "./components/hooks";
import { DisguiseProvider, useDisguise } from "./components/disguise";
import { useSidebarAction } from "./hooks/useSidebarAction";
import { getVscodeApi } from "./utils/vscodeApi";

import "./style/index.less";
import "./style/disguise.less";

const DisguiseToggleListener: React.FC = () => {
  const { startDisguise, enableDisguise } = useDisguise();
  useSidebarAction("toggleDisguise", startDisguise);

  React.useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.data?.action !== "showDisguise") return;
      enableDisguise("vscode");
    };

    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [enableDisguise]);

  return null;
};

const SidebarLeaveListener: React.FC = () => {
  const { disguiseEnabled } = useDisguise();

  React.useEffect(() => {
    if (disguiseEnabled) return;

    const leave = () => {
      if (document.hidden) return;
      getVscodeApi().postMessage({ command: "sidebarPointerLeave" });
    };

    document.documentElement.addEventListener("mouseleave", leave);
    return () => document.documentElement.removeEventListener("mouseleave", leave);
  }, [disguiseEnabled]);

  return null;
};

export const App = () => {
  return (
    <SettingProvider>
      <DisguiseProvider>
        <DisguiseToggleListener />
        <SidebarLeaveListener />
        <div className="app">
          <HashRouter>
            <Routes>
              <Route index path="/" element={<Home />} />
              <Route path="/detail" element={<Detail />} />
              <Route path="/sydwms-detail" element={<SydwmsDetail />} />
              <Route path="/history" element={<History />} />
              <Route path="/answer" element={<Answer />} />
              <Route path="/errors" element={<Errors />} />
              <Route path="/errors-detail" element={<ErrorsDetail />} />
              <Route path="/collections" element={<Errors collection />} />
              <Route path="/collections-detail" element={<ErrorsDetail collection />} />
              <Route path="/papers" element={<Papers />} />
              <Route path="/leaderboard" element={<Leaderboard />} />
              {/* <Route path="*" element={<NotFound />} /> */}
            </Routes>
          </HashRouter>
        </div>
      </DisguiseProvider>
    </SettingProvider>
  );
};
