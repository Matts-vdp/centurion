# Visual components

A visual is markup the app draws with its own components, in its own style: JSX-like tags with string attributes and flags, never code expressions. Several elements at the top level stack.

Write it in your reply as a fenced block, where it belongs in the explanation:

````
The token goes through two checks before the API sees it:

```visual id=flow
<Row arrows>
  <Card title="Server" />
  <Card title="Auth" arrow="checks the token" />
</Row>
```

The second check is the one that fails after a restart.
````

- **`id`** is a short name (letters, digits, `-`), different for each visual in the reply.
- **Checked when you finish.** If a block has errors, you get them with its id; reply with only the corrected blocks, same ids, and they replace the broken ones in place.
- Only in replies: in files (findings, docs) a ```visual block stays code.

## Elements

{{elements}}

## Shared

- **arrow** labels the arrow coming INTO an element from the previous sibling, so never on the first child of an arrowed Row or Column; on each child of a branch Row, its own arrow.
- **tone**: {{tones}} (no tone means neutral). Only for meaning: `ok` = done or good, `bad` = failed, a risk, the cause, `warn` = caution, `running` = in progress, `accent` = the recommended or new thing. Never pick colours yourself.
- **link**: `file:<path>` or `file:<path>:<line>` (relative to your folder; only for files that exist, so leave it off for planned files and library code), `expert:<name>` (one of your experts, or your chat), or an https URL. The user can click it. Inside `<Linked>`, a short word instead is a name: the parts with the same name light up together.
- **step="n"**, on any element inside `<Steps>`: it shows from step n (ghosted before). Number the steps from 1, one `<Step>` caption each. Use Steps for a sequence the reader should follow one move at a time (a request through the system, a migration); a plain flow reads at a glance.
- **choice="key"**, on a Row, Column, Card, Tree, Timeline, Bars, Image or Code in the same block as an `Ask`: that element *is* the option. It gets the option's letter and selects it when clicked, and the Ask draws no row for it, so the option shows once. Use it when an option is a picture of its own (side-by-side cards, a flow per option); small reasons go inside the `Choice` instead. With two Asks in the block, name the question: `choice="cache:redis"`.
- **icon**: one of {{icons}}.
- **Limits:** {{limits}}.
- **Bigger diagrams** (many nodes, arrows that loop back, sequence diagrams, state machines, data models, charts with axes, gantt) are a ```mermaid block in the reply instead. Colour the nodes the point is about with a class, the same meanings as tone: `ok`, `bad`, `warn`, `accent` (the path or node that matters), or `hue0` to `hue5` to tell several parties or repos apart (`A[Ping]:::ok`, or `class done ok` in a state diagram). Leave the rest neutral, and never write `style`, `classDef` or colour values: the classes follow the theme.

## Examples

A flow with a branch:

```visual id=login
<Column arrows>
  <Card icon="monitor" title="Web app">Sends the login form</Card>
  <Card icon="key-round" title="Auth service" repo="auth" arrow="POST /login">Checks the password, issues a token</Card>
  <Row>
    <Card icon="server" title="API" arrow="valid token" />
    <Card icon="circle-x" title="401 page" tone="bad" arrow="expired" />
  </Row>
</Column>
```

Options with their pros and cons:

```visual id=options
<Row>
  <Card title="Refresh in the API client" badge="Recommended" tone="accent">
    One place catches every 401 and retries once.
    <Card icon="check" tone="ok" title="Callers don't change" />
    <Card icon="x" tone="bad" title="The client learns about auth" />
    <More>The client already sets the headers, so it holds the token anyway.</More>
  </Card>
  <Card title="Refresh in a React hook">
    <Card icon="check" tone="ok" title="Easy to follow per screen" />
    <Card icon="x" tone="bad" title="Misses background requests" />
  </Card>
</Row>
```

A finding with its evidence, and the call tree it sits in:

```visual id=finding
<Card icon="bug" tone="bad" title="A refresh in flight writes the cookie back" meta="confirmed">
  <More>logout() cancels the refresh but doesn't wait for it.
    <Code file="src/auth/logout.ts" line="40" mark="42">
export function logout() {
  session.clear();
  refresh.cancel();
}
    </Code>
  </More>
</Card>
<Tree>
  <Item icon="square-function" title="logout()" link="file:src/auth/logout.ts:40">
    <Item tone="bad" title="refresh.cancel()" link="file:src/auth/refresh.ts:88">Never awaited</Item>
    <Item title="router.push('/login')" meta="library" />
  </Item>
</Tree>
```

A request, one step at a time:

```visual id=request
<Steps>
  <Step>The browser sends the form with the session cookie.</Step>
  <Step>Auth checks the token and finds it expired.</Step>
  <Step>The API never sees the request: the user gets the 401 page.</Step>
  <Row arrows>
    <Card step="1" icon="monitor" title="Web app" />
    <Card step="2" icon="key-round" title="Auth" arrow="POST /login" />
    <Card step="3" icon="circle-x" tone="bad" title="401 page" arrow="expired" />
  </Row>
</Steps>
```

Where each part of an explanation sits in the code:

```visual id=expiry
<Linked>
  <Row>
    <Card link="claims" title="Reads the claims" />
    <Card link="expiry" title="Checks the expiry" tone="warn">No clock skew allowed.</Card>
  </Row>
  <Code file="src/auth.ts" line="40" links="41=claims, 42-43=expiry">
export function check(token: string) {
  const claims = verify(token);
  if (claims.exp < Date.now() / 1000) {
    return null;
  }
  </Code>
</Linked>
```

## Inline questions

Put an `Ask` where the reader needs to decide. Keep the keys stable. The user can pick options or answer in their own words. In a chat reply, the ready answers from the turn go out with the user's next message (Enter). On a page, answers go to the page chips and the standalone copy offers **Copy answers**.

The same control appears in `ask_user` question sets. A text-only `ask_user` question opens directly to a multiline answer field. Click a selected radio again or press Space to clear it. Choose **Other** to write a free answer, or **Add a remark** under a selected choice to explain the pick. Sent answers fold to a line with the question and its answer. Click **Change** to reopen it. If the reader replies without answering, **Answer here** reopens the question. A settled page question shows its recorded answer in the same folded style.

Each option appears once, as its Choice. A line of text is enough when the options are simple. When they differ in what they cost and give, put the rows inside the Choice (they draw as bare rows) rather than in Cards before the Ask:

```visual id=cache-choice
<Ask key="cache" title="Where should refreshed tokens be cached?" recommend="memory">
  <Choice key="memory" title="In memory">
    <Card icon="check" tone="ok" title="Nothing new to run" />
    <Card icon="x" tone="bad" title="A restart drops every token" />
    <Card icon="arrow-right" title="Then: a map in auth/cache.ts" />
  </Choice>
  <Choice key="redis" title="In Redis">
    <Card icon="check" tone="ok" title="Survives restarts, shared by every process" />
    <Card icon="x" tone="bad" title="One more service to run and watch" />
    <Card icon="arrow-right" title="Then: a Redis client in auth" />
  </Choice>
</Ask>
```
