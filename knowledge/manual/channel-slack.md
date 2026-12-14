---
id: channel-slack
title: Waka in Slack
summary: Connecting Slack (team admins, Add to Slack) and using Waka there: DMs and @mentions, threads it follows for 7 days, its intro message in channels, and who can use it.
category: chat-apps
visibility: public
status: shipped
coversTools: [no_reply, connect_chat_app]
coversSkills: []
coversChannels: [slack]
ownerDoc: docs/channels.md
---

## What it does

An admin connects the workspace with Add to Slack. Full members can DM Waka, @mention it in channels it has joined or reply in threads it follows. Waka reads the thread for context and keeps a separate session for each person.

When added to a public or private channel, Waka introduces itself and follows the intro thread. The fixed greeting explains how to reach Waka and mentions guest restrictions. It uses the team’s reply language (English by default) and costs no credits.

## Availability and prerequisites

- Slack must be set up for your installation (it is on openwaka.com); otherwise Chat apps lists it as not set up.
- Only team admins can connect or disconnect Slack, and they need permission in Slack to install apps. Members see the connection status.
- One Slack workspace connects to one team, and one team to one workspace.
- There is no link code. Waka checks your Slack profile: if its verified email matches an account already on the team, Waka uses that account. Otherwise, for a full member of the workspace, the first DM or @mention creates a Slack-only membership on the team.
- The intro message needs the Slack app to be told when it joins a channel (the member_joined_channel event). Apps created from Waka's Slack app setup are; an older app can turn it on in its Slack app settings without reinstalling.
- Slack Agent features (the Agent badge, starter prompts in DMs, live working/waiting status, and the native Stop button during a reply) require the Slack app to have Slack's Agent messaging experience (`agent_view`) and the `agent_session_stopped` event enabled. Older Slack apps without those settings continue to work with DMs, @mentions and followed threads.

## How to use it

1. Connect (admins): ask Waka in web chat to connect Slack (Waka shows a connect button directly in chat), or open Chat apps in the web console, choose Add to Slack under Team chat apps, and approve Waka in Slack within 10 minutes in the same browser. The Slack card then shows the connected workspace. Non-admins can ask Waka who the team admins are.
2. Invite Waka into each channel where people should @mention it, for example with /invite @Waka. DMs work without this.
3. DM Waka, or @mention it in a channel or thread. Open chat on the Slack card jumps to Waka in the workspace. When the Slack app has Agent mode enabled, you can also start from the starter prompts in DMs and use Slack's Stop button to cancel your active reply in a thread.
4. Thread follow: Waka follows a thread while it has posted there in the last 7 days (a reply, a file or a scheduled result). Each new post by Waka restarts the 7 days; messages from other people do not. In a followed thread you can reply without an @mention. Waka answers when the reply is meant for it and stays silent when people are talking to each other.
5. Approvals appear as Slack buttons. Scheduled tasks you create in Slack deliver to the same thread or DM.

To disconnect, an admin chooses Disconnect on the Slack card. Waka leaves the workspace and stops replying; removing the app from inside Slack does the same. Adding it again to the same workspace refreshes the connection.

## Limits and boundaries

- In a verified DM, Waka can use your personal and team resources. Verified internal channels and group DMs can use team files, connections, tasks, Docs, MCP servers and team skills.
- In Slack Connect, rooms with guests or an unverified audience, ask for a new Doc or PDF. Waka cannot search your workspace or export existing team Docs. Review the draft, links and files by DM. Within 24 hours, choose **Post here** to make every new Doc public to anyone with the link and send everything to the original thread. **Reject** deletes the draft and new Docs. Both choices remove the DM review and preview files. If the DM fails, only you see a notice.
- A workspace already connected to another Waka team must be disconnected there first. If you cancel in Slack or the 10 minutes pass, nothing is connected; choose Add to Slack again.
- Replies without an @mention reach Waka only from full workspace members already on the team (a matching account or an earlier DM or @mention). Bots, new senders and top-level messages without a mention are ignored, with no notice.
- If you already have a reply running, or an approval or question open, in that thread, a reply without a mention is ignored so it does not cancel that request. An @mention still reaches Waka.
- Slack-only members cannot sign in to the web console and have no admin role. They have no personal memory but can use team and channel memory. Once a verified web account with the same email is on the team, Waka uses that account, including its personal memory.
- Slack guests cannot use Waka unless their verified Slack email matches an account already on the team, in which case they use that account. Other guests get a short reply to a DM or @mention (private in channels) and never become team members.
- People from another workspace, including in Slack Connect channels, cannot start a conversation; Waka tells them privately that it can't reply. In shared channels, Waka uses only that channel's memory.
- The intro message is posted once, only when Waka itself is added. Other people joining, DMs and group DMs produce nothing, and a failed post is not retried.

## Common misconceptions

- "Each member has to add Waka to Slack." No. One admin connects the workspace for the whole team, and there is no link code.
- "Waka responds to every message in the channel." No. It sees only channels it is in, and answers only DMs, @mentions and replies in threads it follows.
- "Anyone in the thread shares my session." No. History and pending approvals stay with each person.
- "Disconnecting Slack removes Slack-only members." No. They stay on the team.
- "No intro message means Waka is broken." Not necessarily. The Slack app may not be set up to be told when it joins a channel; DMs and @mentions still work.
