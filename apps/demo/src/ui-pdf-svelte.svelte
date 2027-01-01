<!-- A PDF in the page, Svelte. -->
<script lang="ts">
  import PdfViewer from './outside/PdfViewer.svelte';
  import { plan, worker } from './ui-pdf-setup.ts';
</script>

<main class="ui-pdf"><PdfViewer label="Delivery plan" src={plan} {worker} fileName="delivery-plan.pdf" /></main>
