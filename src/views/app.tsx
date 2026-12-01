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
import { SettingProvider, useSetting } from "./components/hooks";
import { DisguiseProvider, useDisguise } from "./components/disguise";
import { useSidebarAction } from "./hooks/useSidebarAction";

import "./style/index.less";
import "./style/disguise.less";

const DisguiseToggleListener: React.FC = () => {
  const { startDisguise } = useDisguise();
  useSidebarAction("toggleDisguise", startDisguise);

  return null;
};

const SidebarLeaveListener: React.FC = () => {
  const { disguiseEnabled, enableDisguise } = useDisguise();
  const { setting } = useSetting();

  React.useEffect(() => {
    if (disguiseEnabled || !setting.autoHideOnMouseLeave) return;

    const leave = () => {
      if (document.hidden) return;
      enableDisguise("vscode");
    };

    document.documentElement.addEventListener("mouseleave", leave);
    return () => document.documentElement.removeEventListener("mouseleave", leave);
  }, [disguiseEnabled, enableDisguise, setting.autoHideOnMouseLeave]);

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
