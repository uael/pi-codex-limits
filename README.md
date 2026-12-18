# pi-codex-limits

Shows in the footer of [Pi](https://pi.dev) how much of its Codex limits your ChatGPT subscription used, while the model is one of the provider `openai-codex`.

Each reply of Codex tells the limits of the account, so the extension makes no request of its own. It shows the percent used of the fullest window, such as `codex 62%`, and when that window resets once it is full. A window that has reset since counts as empty. Every Pi of the machine shares what the last reply told, in `~/.pi/agent/codex-limits/limits.json`, so a new session shows the limits before its first reply.

## Install

```sh
pi install git:github.com/uael/pi-codex-limits
```

## Use

Nothing to call. Choose a model of `openai-codex`, such as with `/model`, and the footer shows the limits after the first reply.
