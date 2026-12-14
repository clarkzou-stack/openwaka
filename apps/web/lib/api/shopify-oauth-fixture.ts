import type { ServiceDetail } from "@waka/connector-client";

/** OAuth fields from the hosted Shopify service details on 2026-10-20. The recording excludes secrets and tokens. */
export const SHOPIFY_REQUESTED_SCOPES = ["read_orders", "write_orders", "read_products", "write_products"] as const;

function shopifyOAuthConfig(configured: boolean) {
  return {
    service: "shopify",
    clientConfigPolicy: "user_required",
    configured,
    nextConnectSource: configured ? "user" : "unconfigured",
    clientConfigFields: [
      {
        key: "shopDomain",
        label: "Shop domain",
        location: "extra",
        inputType: "text",
        required: true,
        connectOnly: true,
        placeholder: "acme.myshopify.com",
        description: "The myshopify.com domain of the store to authorize with your own Shopify app.",
      },
      {
        key: "requestedScopes",
        label: "Requested scopes",
        location: "extra",
        inputType: "string_array",
        required: true,
        connectOnly: true,
        defaultValue: [...SHOPIFY_REQUESTED_SCOPES],
        description:
          "Start with read_orders, write_orders, read_products, and write_products. Add read_customers/write_customers and read_inventory/write_inventory when needed. Match your Shopify app configuration; protected customer data and some scopes require Shopify approval. Setup guide: https://oomol.com/docs/shopify-oauth-app/.",
      },
    ],
  };
}

export function shopifyDetail(configured: boolean): ServiceDetail {
  return {
    service: "shopify",
    displayName: "Shopify",
    searchAliases: [],
    iconUrl: null,
    homepageUrl: "https://shopify.dev",
    categories: [{ id: "commerce", displayName: "Commerce" }],
    authTypes: ["api_key", "oauth2"],
    apiKeyConfig: null,
    customCredentialConfig: null,
    oauthClientConfig: shopifyOAuthConfig(configured),
  };
}
