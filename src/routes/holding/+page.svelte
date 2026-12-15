<svelte:head>
  <title>Back in a moment · Regno Apps</title>
  <meta http-equiv="refresh" content="5" />
</svelte:head>

<main>
  <div class="dots" aria-hidden="true"><span></span><span></span><span></span></div>
  <h1>Back in a moment</h1>
  <p>Regno Apps is being updated. This page reloads by itself.</p>
</main>

<style>
  main { min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 8px; padding: 24px; text-align: center; }
  h1 { margin: 12px 0 0; font: 600 1.4rem var(--display); }
  p { margin: 0; color: var(--ink-dim); }
  .dots { display: flex; gap: 8px; }
  .dots span { width: 10px; height: 10px; border-radius: 50%; background: var(--signal); opacity: 0.25; animation: blink 1.2s infinite; }
  .dots span:nth-child(2) { animation-delay: 0.2s; }
  .dots span:nth-child(3) { animation-delay: 0.4s; }
  @keyframes blink { 40% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .dots span { animation: none; opacity: 0.6; } }
</style>
