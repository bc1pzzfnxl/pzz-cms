import { env } from "cloudflare:workers";
import { createContent } from "@pzz-cms/core";

/** Shared content module bound to the app's D1 database (stateless). */
export const content = createContent(env.DB);
