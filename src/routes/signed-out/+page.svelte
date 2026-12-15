<script lang="ts">
  import { LOGO } from '#lib/apps.ts';
  let { data } = $props();
  const MESSAGES = {
    denied: ['No access', 'This Regno account does not have access to Regno Apps. Ask the owner to add you, or use a different account.'],
    expired: ['Sign-in expired', 'That sign-in took too long or was started in another browser. Try again.'],
    failed: ['Sign-in did not work', 'Regno sign-in could not be completed. Try again in a moment.']
  } as const;
  const [title, lead] = $derived(data.reason ? MESSAGES[data.reason] : ['Signed out', 'You are signed out of Regno Apps.']);
</script>

<svelte:head><title>{title} · Regno Apps</title></svelte:head>

<main>
  <img src={LOGO} alt="Regno" width="48" height="48" />
  <h1>{title}</h1>
  <p>{lead}</p>
  <div class="actions">
    {#if data.user}
      <a class="btn" href="/">Open Regno Apps</a>
    {:else}
      <a class="btn" href="/login/regno">Sign in with Regno</a>
    {/if}
    {#if data.reason === 'denied' && data.switchAccount}
      <a class="link" href={data.switchAccount}>Use a different account</a>
    {/if}
  </div>
</main>

<style>
  main { min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; text-align: center; }
  h1 { margin: 8px 0 0; font: 600 1.4rem var(--display); }
  p { margin: 0; max-width: 28rem; color: var(--ink-dim); }
  .actions { display: grid; gap: 12px; justify-items: center; margin-top: 8px; }
  .btn {
    display: inline-flex; align-items: center; height: 40px; padding: 0 18px; border-radius: var(--r-sm);
    background: var(--signal); color: var(--on-signal); font-weight: 600; text-decoration: none;
  }
  .btn:hover { background: var(--signal-2); }
  .link { color: var(--signal-2); font-size: 0.9rem; }
</style>
