`notify` (on by default) tells the manager to wake the calling chat when the expert finishes the turn your message started.

- **On:** when that turn ends, your chat gets a `[Manager notification]` message. You then read the expert's reply with `get_expert_output`. If several notifications arrive close together, they're combined into one message.
- **Off:** nothing is sent back. You check the expert yourself with `list_experts` or `get_expert_output`.

Either way, `message_expert` returns right away and never waits for the reply. Your message goes into the expert's queue and runs after any messages already there.

If you pause notifications for a chat in the UI, they wait in its queue and other messages go ahead of them. When you resume, they're merged into one message.