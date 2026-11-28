With `notify` on (the default), you get a `[Manager notification]` when the expert finishes the turn your message started. `message_expert` itself never waits for the expert, so the notification is how you learn the turn is done. It doesn't include the reply; you read that with `get_expert_output`. If several notifications arrive in a row, they're combined into one message.

With `notify: false`, the message is still queued and handled, but nothing tells you when it's finished.

A related setting: the user can pause notifications per chat in the UI. While they're paused, the notifications wait in the queue and other messages go first. When the user resumes, the held ones are merged into one message.