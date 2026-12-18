# pi-codex-limits

Shows in the footer of [Pi](https://pi.dev) how much of its Codex limits your ChatGPT subscription used, whenever Pi is signed in to the provider `openai-codex`.

Each reply of Codex tells the limits of the account, so the extension makes no request of its own. It shows the percent used of each window, the shortest first, such as `codex 12/62%`, or when the limit resets once a window is full. A window that has reset since counts as empty. While the model is of `openai-codex`, the name is in bold, followed by a bar of the fullest window. Every Pi of the machine shares what the last reply told, in `~/.pi/agent/codex-limits/limits.json`, so a new session shows the limits before its first reply.

## Install

```sh
pi install git:github.com/uael/pi-codex-limits
```

## Use

Nothing to call. Sign in with `/login openai-codex`, and the footer shows the limits after the first reply of a model of `openai-codex`.
