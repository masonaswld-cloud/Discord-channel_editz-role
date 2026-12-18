
const express = require("express");
const {
  Client,
  GatewayIntentBits,
  PermissionsBitField
} = require("discord.js");

const app = express();

app.use(express.json({ limit: "10kb" }));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY;
const BOT_TOKEN = process.env.BOT_TOKEN;

if (!API_KEY || !BOT_TOKEN) {
  console.error("Missing API_KEY or BOT_TOKEN environment variable.");
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const permissions = {
  view_channel: "ViewChannel",
  send_messages: "SendMessages",
  manage_messages: "ManageMessages",
  embed_links: "EmbedLinks",
  attach_files: "AttachFiles",
  read_message_history: "ReadMessageHistory",
  mention_everyone: "MentionEveryone",
  use_application_commands: "UseApplicationCommands",
  manage_channels: "ManageChannels",
  manage_roles: "ManageRoles",
  add_reactions: "AddReactions"
};

const isSnowflake = value =>
  typeof value === "string" && /^\d{17,20}$/.test(value);

app.get("/", (req, res) => {
  res.json({
    ok: true,
    name: "Discord Channel Permission API",
    version: "5.0.0",
    status: client.isReady() ? "online" : "connecting"
  });
});

app.post("/edit-channel-permission", async (req, res) => {
  try {
    // API authentication
    if (req.headers["x-api-key"] !== API_KEY) {
      return res.status(401).json({
        ok: false,
        error: "Invalid API key."
      });
    }

    if (!client.isReady()) {
      return res.status(503).json({
        ok: false,
        error: "Discord bot is not ready."
      });
    }

    const {
      channel_id,
      role_id,
      permission,
      permission2,
      permission3,
      permission4,
      permission5,
      action
    } = req.body || {};

    // Validate IDs
    if (!isSnowflake(channel_id) || !isSnowflake(role_id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid channel_id or role_id."
      });
    }

    // Validate action
    const selectedAction =
      typeof action === "string" ? action.trim().toLowerCase() : "";

    if (!["allow", "deny", "reset"].includes(selectedAction)) {
      return res.status(400).json({
        ok: false,
        error: "Action must be allow, deny, or reset."
      });
    }

    // Collect permissions
    const selected = [
      permission,
      permission2,
      permission3,
      permission4,
      permission5
    ]
      .filter(p => typeof p === "string" && p.trim())
      .map(p => p.trim().toLowerCase());

    const unique = [...new Set(selected)];

    if (unique.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "At least one permission is required."
      });
    }

    // Validate permissions
    for (const perm of unique) {
      if (!permissions[perm]) {
        return res.status(400).json({
          ok: false,
          error: `Invalid permission: ${perm}`,
          available_permissions: Object.keys(permissions)
        });
      }
    }

    // Fetch channel
    const channel = await client.channels.fetch(channel_id);

    if (!channel || !channel.guild || !channel.permissionOverwrites) {
      return res.status(404).json({
        ok: false,
        error: "Channel not found or unsupported."
      });
    }

    // Fetch role
    const role = await channel.guild.roles.fetch(role_id);

    if (!role) {
      return res.status(404).json({
        ok: false,
        error: "Role not found in this server."
      });
    }

    // Check bot permissions
    const botMember = await channel.guild.members.fetch(client.user.id);

    if (!botMember.permissionsIn(channel).has(
      PermissionsBitField.Flags.ManageRoles
    )) {
      return res.status(403).json({
        ok: false,
        error: "Bot needs Manage Roles permission in this channel."
      });
    }

    // Build permission changes
    const flags = {};

    for (const perm of unique) {
      flags[permissions[perm]] =
        selectedAction === "allow" ? true :
        selectedAction === "deny" ? false :
        null;
    }

    // Apply changes
    await channel.permissionOverwrites.edit(role, flags, {
      reason: "Permission update through API"
    });

    return res.json({
      ok: true,
      message: "Channel permissions updated successfully.",
      channel_id: channel.id,
      role_id: role.id,
      role_name: role.name,
      permissions: unique,
      action: selectedAction
    });

  } catch (error) {
    console.error("Permission API Error:", error);

    const status =
      error.code === 50013 ? 403 :
      error.code === 10003 ? 404 :
      error.code === 10011 ? 404 :
      500;

    return res.status(status).json({
      ok: false,
      error:
        error.code === 50013
          ? "Discord denied this action. Check the bot's permissions and role hierarchy."
          : error.message || "Internal server error.",
      discord_code: error.code || null
    });
  }
});

// Start API only after Discord connects
async function start() {
  try {
    await client.login(BOT_TOKEN);

    app.listen(PORT, () => {
      console.log(`API running on port ${PORT}`);
      console.log(`Bot logged in as ${client.user.tag}`);
    });
  } catch (error) {
    console.error("Startup failed:", error);
    process.exit(1);
  }
}

start();
