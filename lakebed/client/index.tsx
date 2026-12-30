// Puts the same page as index.html on Lakebed and connects it to the account. The app itself is
// in src/. Nothing here draws anything.
import { createClient, signInWithGoogle, signOut, useAuth } from "lakebed/client";
import { useEffect } from "preact/hooks";
import type server from "../server";
import { body, head, script, styles } from "../shared/page";
import type { AccountState, Changes } from "../shared/types";

const client = createClient<typeof server>();

// From src/js/sync.js. The app's script is a plain one, so its functions are global.
declare global {
  interface Window {
    connectAccount(backend: { signIn(): void; signOut(): void; save(changes: Changes): Promise<unknown> }): void;
    accountChanged(account: { status: "loading" } | (AccountState & { userId: string | null })): void;
  }
}

// Runs once, when this file loads and before anything is drawn, so the timer is there even if the account isn't
document.title = "Rest Timer";
document.head.insertAdjacentHTML("beforeend", head);
const style = document.createElement("style");
style.textContent = styles;
document.head.append(style);
document.body.insertAdjacentHTML("beforeend", body);
const app = document.createElement("script");
app.textContent = script;
document.body.append(app);

export function App() {
  const auth = useAuth();
  const account = client.useQuery("account");
  const save = client.useMutation("save");

  useEffect(() => {
    window.connectAccount({
      // The app shows no name or picture, so it doesn't ask for them
      signIn: () => void signInWithGoogle({ requestPii: false }),
      signOut: () => void signOut(),
      save
    });
  }, []);
  useEffect(() => {
    if (auth.isLoading || !account) window.accountChanged({ status: "loading" });
    else window.accountChanged({ ...account, userId: auth.userId });
  }, [auth.isLoading, auth.userId, account]);
  return null;
}
