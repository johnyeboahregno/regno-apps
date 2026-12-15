<script lang="ts">
  // "Sign out": clear this host's cookie (POST /logout), then go to the Mothership, which ends its session and comes back here.
  // A fetch and a navigation, not a form: Chrome checks a form's redirects against the page's form-action policy, and the
  // Mothership is deliberately not in it.
  let busy = $state(false);
  let failed = $state(false);

  async function signOut() {
    busy = true;
    failed = false;
    try {
      const response = await fetch('/logout', { method: 'POST' });
      const { next } = (await response.json()) as { next?: string };
      if (!response.ok || !next) throw new Error('refused');
      location.assign(next);
    } catch {
      failed = true;
      busy = false;
    }
  }
</script>

<button type="button" class="signout" onclick={signOut} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</button>
{#if failed}<span class="failed" role="alert">Could not sign out. Try again.</span>{/if}

<style>
  .signout {
    height: 38px; padding: 0 12px; background: var(--panel); color: var(--ink); border: 1px solid var(--line);
    border-radius: var(--r-sm); font: inherit; font-size: 0.9rem; cursor: pointer;  /* the same as the nav links beside it */
  }
  .signout:hover:not(:disabled) { background: var(--signal-hover); border-color: var(--signal); }
  .signout:disabled { cursor: progress; opacity: 0.7; }
  .failed { color: var(--danger); font-size: 0.8rem; }
</style>
