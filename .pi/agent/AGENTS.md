## MCP servers

MCP tools are reachable only from `codemode` scripts (`pi__codemode` under the Cursor SDK). When a request touches an outside service or names an MCP tool, list the connected servers first:

```js
const names = [...new Set(ALL_TOOLS.filter((t) => t.name.startsWith("mcp__")).map((t) => t.name.split("__")[1]))];
return Promise.all(names.map(async (name) => {
  const ns = await describeNamespace(`mcp__${name}`);
  return { server: name, about: ns?.description ?? ns?.instructions?.split("\n")[0] ?? "", tools: ns?.tools?.length ?? 0 };
}));
```

Then read a server's tool names with `describeNamespace("mcp__<server>")` and a tool's arguments with `describeTool(name)`, and call `tools.mcp__<server>__<tool>(args)`.

## Subagents

Delegation with `subagent` is pre-authorized for the work below; treat it as the operator asking.

- **Recon** goes to `scout`: any question about how code works, how a flow runs, or how parts of the codebase compare. Scouts are your first tool call, one per area, launched in parallel; your own reads verify details a scout reported. A question about one named file or symbol is yours to answer directly.
- **Research** on libraries, APIs and the web goes to `researcher`.
- **Review** goes to `reviewer` before you report a change as done when it touches more than one file or changes behavior.
- **Hard calls** go to `oracle`: architecture decisions, or a bug that survived your first fix attempt.

`worker`, `delegate` and every other agent launch on the operator's request.

Recon trades a minute of latency for a main context that stays small and focused on synthesis; take that trade.

Children run async, and their completion reliably wakes this session, including under the Cursor SDK. Launch, say what each child is investigating, and end your turn; synthesize their reports when the session wakes.

Under the Cursor SDK the tool is `pi__subagent`; read its schema with `GetDynamicTools` once per session. The "Cursor native tools (including task/subagents): disabled" notice covers only Cursor's own `task` tool.
