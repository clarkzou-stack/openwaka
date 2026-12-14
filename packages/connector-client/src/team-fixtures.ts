/** Sanitized hosted payloads recorded 2026-10-20 from connector.oomol.com. No team key, OAuth state, or provider secret. */
export const recordedServiceDetails: readonly unknown[] = [
  {
    "service": "github",
    "displayName": "GitHub",
    "searchAliases": [],
    "iconUrl": "https://static.oomol.com/logo/third-party/github.png",
    "homepageUrl": "https://github.com",
    "categories": [
      {
        "id": "developer_tools",
        "displayName": "Developer Tools"
      }
    ],
    "authTypes": [
      "oauth2"
    ],
    "apiKeyConfig": null,
    "customCredentialConfig": null,
    "federatedCredentialConfig": null,
    "oauthClientConfig": {
      "service": "github",
      "clientConfigPolicy": "default_only",
      "tokenEndpointAuthMethod": "client_secret_post",
      "configured": true,
      "nextConnectSource": "default",
      "oauthScopes": [
        "read:user",
        "user:email",
        "repo",
        "workflow",
        "delete_repo"
      ],
      "authorizationOptions": [
        {
          "id": "read:user",
          "label": "Basic account information",
          "description": "Read the connected GitHub account profile so OOMOL can identify this connection.",
          "required": true,
          "defaultSelected": true,
          "risk": "standard"
        },
        {
          "id": "repo",
          "label": "Repository access",
          "description": "Read and modify public and private repositories, issues, pull requests, statuses, and repository contents.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "user:email",
          "label": "Email addresses",
          "description": "Read email addresses associated with the connected GitHub account.",
          "required": false,
          "defaultSelected": false,
          "risk": "sensitive"
        },
        {
          "id": "workflow",
          "label": "GitHub Actions workflows",
          "description": "Create and update GitHub Actions workflow files.",
          "required": false,
          "defaultSelected": false,
          "risk": "sensitive",
          "requires": [
            "repo"
          ]
        },
        {
          "id": "delete_repo",
          "label": "Delete repositories",
          "description": "Permanently delete repositories through GitHub.",
          "required": false,
          "defaultSelected": false,
          "risk": "destructive"
        }
      ]
    }
  },
  {
    "service": "shopee",
    "displayName": "Shopee",
    "searchAliases": [
      "Shopee Open Platform",
      "虾皮",
      "虾皮跨境电商"
    ],
    "iconUrl": "https://static.oomol.com/logo/third-party/shopee.svg",
    "homepageUrl": "https://www.shopee.com/",
    "categories": [
      {
        "id": "cross_border_ecommerce",
        "displayName": "Cross-border E-commerce"
      }
    ],
    "authTypes": [
      "oauth2"
    ],
    "apiKeyConfig": null,
    "customCredentialConfig": null,
    "federatedCredentialConfig": null,
    "oauthClientConfig": {
      "service": "shopee",
      "clientConfigPolicy": "default_only",
      "tokenEndpointAuthMethod": "none",
      "configured": true,
      "nextConnectSource": "default",
      "oauthScopes": [
        "all"
      ],
      "clientConfigFields": [
        {
          "key": "partnerKey",
          "label": "Partner Key",
          "description": "The API Partner Key from the Shopee Open Platform App details page.",
          "location": "secretExtra",
          "inputType": "password",
          "required": true
        },
        {
          "key": "environment",
          "label": "Environment",
          "description": "Use sandbox for the Test Partner ID and production for the Live Partner ID.",
          "location": "extra",
          "inputType": "text",
          "required": true,
          "defaultValue": "production"
        }
      ]
    }
  },
  {
    "service": "slack",
    "displayName": "Slack",
    "searchAliases": [],
    "iconUrl": "https://static.oomol.com/logo/third-party/Slack.svg",
    "homepageUrl": "https://slack.com",
    "categories": [
      {
        "id": "communication",
        "displayName": "Communication"
      },
      {
        "id": "productivity",
        "displayName": "Productivity"
      }
    ],
    "authTypes": [
      "oauth2"
    ],
    "apiKeyConfig": null,
    "customCredentialConfig": null,
    "federatedCredentialConfig": null,
    "oauthClientConfig": {
      "service": "slack",
      "clientConfigPolicy": "default_only",
      "tokenEndpointAuthMethod": "client_secret_post",
      "configured": true,
      "nextConnectSource": "default",
      "oauthScopes": [
        "channels:read",
        "groups:read",
        "im:read",
        "mpim:read",
        "users:read",
        "channels:history",
        "groups:history",
        "im:history",
        "mpim:history",
        "files:read",
        "reactions:read",
        "chat:write",
        "im:write",
        "files:write",
        "reactions:write",
        "search:read",
        "search:read.public",
        "search:read.private"
      ],
      "authorizationOptions": [
        {
          "id": "channels:read",
          "label": "Public channels",
          "description": "List public Slack channels and read their metadata.",
          "required": true,
          "defaultSelected": true,
          "risk": "standard"
        },
        {
          "id": "channels:history",
          "label": "Public channel messages",
          "description": "Read message history in public Slack channels.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive",
          "requires": [
            "channels:read"
          ]
        },
        {
          "id": "groups:read",
          "label": "Private channels",
          "description": "List private channels that the connected user can access.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "groups:history",
          "label": "Private channel messages",
          "description": "Read message history in private Slack channels.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive",
          "requires": [
            "groups:read"
          ]
        },
        {
          "id": "users:read",
          "label": "User directory",
          "description": "Read Slack user profiles and directory information.",
          "required": false,
          "defaultSelected": true,
          "risk": "standard"
        },
        {
          "id": "im:read",
          "label": "Direct messages",
          "description": "Read direct-message conversation metadata.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "im:history",
          "label": "Direct message history",
          "description": "Read direct-message history.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive",
          "requires": [
            "im:read"
          ]
        },
        {
          "id": "mpim:read",
          "label": "Group direct messages",
          "description": "Read group direct-message conversation metadata.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "mpim:history",
          "label": "Group direct message history",
          "description": "Read group direct-message history.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive",
          "requires": [
            "mpim:read"
          ]
        },
        {
          "id": "files:read",
          "label": "Files",
          "description": "Read files shared in Slack.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "reactions:read",
          "label": "Reactions",
          "description": "Read reactions on Slack messages.",
          "required": false,
          "defaultSelected": true,
          "risk": "standard"
        },
        {
          "id": "chat:write",
          "label": "Send messages",
          "description": "Send messages as the connected Slack user.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "im:write",
          "label": "Send direct messages",
          "description": "Send direct messages as the connected Slack user.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive",
          "requires": [
            "im:read"
          ]
        },
        {
          "id": "files:write",
          "label": "Upload files",
          "description": "Upload files to Slack.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "reactions:write",
          "label": "Manage reactions",
          "description": "Add and remove reactions on Slack messages.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "search:read",
          "label": "Legacy message search",
          "description": "Search messages with Slack's legacy search API.",
          "required": false,
          "defaultSelected": true,
          "risk": "sensitive"
        },
        {
          "id": "search:read.public",
          "label": "Public message search",
          "description": "Search public-channel messages with Slack Real-time Search.",
          "required": false,
          "defaultSelected": false,
          "risk": "sensitive"
        },
        {
          "id": "search:read.private",
          "label": "Private message search",
          "description": "Search private-channel messages with Slack Real-time Search.",
          "required": false,
          "defaultSelected": false,
          "risk": "sensitive",
          "requires": [
            "search:read.public"
          ]
        }
      ]
    }
  },
];

const documentInput = {
  type: "object",
  properties: { documentId: { type: "string", minLength: 1 } },
  required: ["documentId"],
  additionalProperties: false,
};

export const recordedActions: Readonly<Record<string, unknown>> = {
  "document_service.get_document": {
    action: {
      id: "document_service.get_document",
      service: "document_service",
      name: "get_document",
      description: "Read a document's title and revision.",
      operationType: "read",
      requiredScopes: ["document_service.document.read"],
      providerPermissions: ["document:read"],
      inputSchema: documentInput,
      outputSchema: { type: "object", properties: { title: { type: "string" }, revision: { type: "integer" } } },
    },
  },
  "document_service.revert_document": {
    action: {
      id: "document_service.revert_document",
      service: "document_service",
      name: "revert_document",
      description: "Restore a document to its previous revision.",
      operationType: "destructive",
      requiredScopes: ["document_service.document.write"],
      providerPermissions: ["document:write"],
      inputSchema: documentInput,
      outputSchema: { type: "object", properties: { revision: { type: "integer" } } },
    },
  },
};
