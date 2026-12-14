import { localDev, placeholderAuth, vercelOidc } from "eve/channels/auth";
import { eveChannel } from "eve/channels/eve";

import { evalAuth } from "../lib/eval-auth";

// Keep Eve's default auth chain for all ordinary callers.
export default eveChannel({ auth: [evalAuth, vercelOidc(), localDev(), placeholderAuth()] });
