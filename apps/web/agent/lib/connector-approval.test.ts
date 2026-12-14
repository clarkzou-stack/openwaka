import assert from "node:assert/strict";
import { test } from "node:test";

import { connectorNeedsApproval, outgoingConnectorAction } from "./connector-approval";

const write = { operationType: "write" };
const read = { operationType: "read" };

test("outgoing verbs require approval across provider operations and catalog labels", () => {
  for (const id of [
    "mailchimp.send_campaign", "x.send_whatsapp_message", "twilio.send_mms", "hubspot.publish_newsletter",
    "slack.broadcast_announcement", "slack.broadcast_update", "pagerduty.notify_oncall", "crm.notify_customers",
    "shop.dispatch_order", "shop.deliver_order", "feed.post_update", "feed.post_draft_to_channel",
    "feed.post_from_template", "mail.send_draft",
  ]) {
    assert.equal(outgoingConnectorAction(write, id), true, id);
    assert.equal(outgoingConnectorAction(read, id), false, id);
  }
  for (const verb of [
    "sends", "resend", "resends", "forward", "forwards", "reply", "replies", "publishes", "broadcasts",
    "notifies", "dispatches", "delivers", "tweet", "tweets", "retweet", "retweets", "repost", "reposts",
    "invite", "invites", "share", "shares", "posts",
  ]) {
    assert.equal(outgoingConnectorAction({ ...write, description: verb + " an update" }, "service.action"), true, verb);
  }
});

test("drafts, templates and internal writes can run directly", () => {
  for (const id of [
    "mail.create_draft", "mail.create_email_draft", "mail.save_draft", "mail.update_draft", "mail.create_template",
    "feed.post_draft", "feed.posts.create_template", "feed.post_message_template", "feed.create_post_draft",
    "crm.create_record", "sheets.update_spreadsheet_row", "notes.create_page", "tasks.create_task",
  ]) {
    assert.equal(outgoingConnectorAction(write, id), false, id);
  }
});

test("deleting a post requires individual approval and is ineligible for an outgoing batch", () => {
  const action = { service: "feed", operationType: "destructive" };
  assert.equal(connectorNeedsApproval(action, "feed.posts.delete"), true);
  assert.equal(outgoingConnectorAction(action, "feed.posts.delete"), false);
});

test("meetings with participants or enabled notifications require approval", () => {
  for (const input of [
    { attendees_info: [{ email: "guest@example.test" }] }, { requiredAttendees: "guest@example.test" },
    { optional_attendees: ["guest"] }, { settings: { meeting_invitees: ["guest"] } },
    { data: { participants: [{ id: "guest" }] } }, { changes: [[{ guest: { id: "guest" } }]] },
    { settings: { notifyTeam: true } }, { data: { sendEvent: { sendNotifications: "true" } } },
    { calendar_send_updates: "externalOnly" }, { options: [{ notify: "external" }] }, { sendNotification: "all" },
    { participantsToNotify: ["guest"] },
  ]) {
    assert.equal(outgoingConnectorAction(write, "calendar.createMeeting", input), true, JSON.stringify(input));
    assert.equal(outgoingConnectorAction(read, "calendar.getMeeting", input), false);
    assert.equal(outgoingConnectorAction(write, "crm.create_record", input), false);
  }
});

test("solo events with empty participants, boolean guest settings, or disabled notifications can run directly", () => {
  for (const value of [[], {}, "", " ", null, undefined, false]) {
    assert.equal(outgoingConnectorAction(write, "calendar.create_event", { attendees: value }), false);
  }
  assert.equal(
    outgoingConnectorAction(write, "calendar.create_event", {
      summary: "Focus hold",
      guestsCanInviteOthers: true,
      guestsCanSeeOtherGuests: true,
      guestsCanModify: false,
      attendeesOmitted: true,
    }),
    false,
  );
  for (const value of [false, "false", "none", "", null, undefined]) {
    assert.equal(outgoingConnectorAction(write, "calendar.create_event", { options: { notifyGuests: value } }), false);
  }
});

test("calendar input traversal terminates on cycles and visits other branches", () => {
  const values: unknown[] = [];
  const input = { data: values };
  values.push(input, values);
  assert.equal(outgoingConnectorAction(write, "calendar.create_event", input), false);
  values.push({ participant: "guest" });
  assert.equal(outgoingConnectorAction(write, "calendar.create_event", input), true);
});
