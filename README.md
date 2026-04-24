# CoreLoop AI

Your AI game design partner — a specialized assistant built exclusively for game designers.

## What it does

CoreLoop AI is a chat interface powered by your own Anthropic API key. It connects you to a game design expert persona with deep knowledge of:

- Core loops, MDA framework, player motivation
- Progression systems, economy design, game feel
- Level design, narrative design, UX
- All major genres: action, RPG, roguelike, strategy, F2P mobile, and more

## Setup

### 1. Get an Anthropic API key

1. Go to [console.anthropic.com](https://console.anthropic.com) and create an account
2. Navigate to **API Keys**
3. Click **Create Key** and copy it (starts with `sk-ant-`)

### 2. Run the app

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 3. Enter your API key

On first launch, paste your `sk-ant-...` key into the onboarding screen. It is saved to `localStorage` — it never leaves your browser.

## Tech stack

- **Next.js 14** (App Router)
- **React 19**
- **Tailwind CSS v4**
- **Anthropic SDK** — streaming via Server-Sent Events
- **No database** — everything is stored in `localStorage`
- **No auth** — API key lives in your browser only

## Project structure

```
app/
  page.tsx          # Root: shows Onboarding or ChatScreen
  layout.tsx        # HTML shell + global styles
  globals.css       # Tailwind + custom markdown styles
  api/
    chat/
      route.ts      # Streaming API route (proxies to Anthropic)
components/
  Onboarding.tsx    # API key setup screen
  ChatScreen.tsx    # Main chat UI with sidebar
  Sidebar.tsx       # Chat history + new chat button
  MessageBubble.tsx # User / assistant message renderer
lib/
  types.ts          # ChatSession, Message interfaces
  storage.ts        # localStorage read/write helpers
```

## Notes

- Your API key is only stored in your browser's `localStorage`
- Chat history is persisted locally — clearing browser data will reset it
- The assistant uses `claude-sonnet-4-20250514` with a 4096-token limit
- Responses stream in real time as they are generated
