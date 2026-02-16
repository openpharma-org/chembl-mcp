#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import axios, { AxiosInstance } from 'axios';

class ChEMBLServer {
  private server: Server;
  private api: AxiosInstance;

  constructor() {
    this.server = new Server(
      { name: 'chembl-mcp-server', version: '1.0.0' },
      { capabilities: { tools: {} } }
    );

    this.api = axios.create({
      baseURL: 'https://www.ebi.ac.uk/chembl/api/data',
      timeout: 30000,
      headers: {
        'User-Agent': 'ChEMBL-MCP-Server/1.0.0',
        'Accept': 'application/json',
      },
    });

    this.setupToolHandlers();

    this.server.onerror = (error: unknown) => console.error('[MCP Error]', error);
    process.on('SIGINT', async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  private setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: 'chembl_info',
          description:
            'Unified ChEMBL database access for bioactive drug-like compounds (EMBL-EBI). ' +
            '2.4M+ compounds, 1.5M+ assays, 16M+ bioactivities. Methods: ' +
            'compound_search (search molecules by name/SMILES/ID), ' +
            'target_search (search biological targets), ' +
            'get_bioactivity (compound-target activity data), ' +
            'get_mechanism (mechanism of action), ' +
            'drug_search (search drugs by indication or name), ' +
            'get_admet (ADMET/drug-likeness properties).',
          inputSchema: {
            type: 'object',
            properties: {
              method: {
                type: 'string',
                enum: [
                  'compound_search',
                  'target_search',
                  'get_bioactivity',
                  'get_mechanism',
                  'drug_search',
                  'get_admet',
                ],
                description:
                  'The ChEMBL operation to perform.',
              },
              query: {
                type: 'string',
                description: 'Search query (for compound_search, target_search, drug_search)',
              },
              chembl_id: {
                type: 'string',
                description: 'ChEMBL ID e.g. "CHEMBL25" (for get_bioactivity, get_mechanism, get_admet)',
              },
              target_id: {
                type: 'string',
                description: 'Target ChEMBL ID to filter bioactivity (optional, for get_bioactivity)',
              },
              limit: {
                type: 'number',
                description: 'Maximum results to return (default 20)',
              },
            },
            required: ['method'],
          },
        },
      ],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request: unknown) => {
      const req = request as { params: { name: string; arguments?: Record<string, unknown> } };
      const { name, arguments: args } = req.params;

      if (name !== 'chembl_info') {
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
      }

      const a = (args || {}) as Record<string, unknown>;
      if (!a.method || typeof a.method !== 'string') {
        throw new McpError(ErrorCode.InvalidParams, '"method" parameter is required');
      }

      try {
        switch (a.method) {
          case 'compound_search':
            return await this.compoundSearch(a);
          case 'target_search':
            return await this.targetSearch(a);
          case 'get_bioactivity':
            return await this.getBioactivity(a);
          case 'get_mechanism':
            return await this.getMechanism(a);
          case 'drug_search':
            return await this.drugSearch(a);
          case 'get_admet':
            return await this.getAdmet(a);
          default:
            throw new McpError(ErrorCode.MethodNotFound, `Unknown method: ${a.method}`);
        }
      } catch (error) {
        if (error instanceof McpError) throw error;
        return {
          content: [
            {
              type: 'text' as const,
              text: `Error in ${a.method}: ${error instanceof Error ? error.message : 'Unknown error'}`,
            },
          ],
          isError: true,
        };
      }
    });
  }

  private ok(data: unknown) {
    return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
  }

  // ---------------------------------------------------------------------------
  // compound_search
  // ---------------------------------------------------------------------------
  private async compoundSearch(args: Record<string, unknown>) {
    const query = args.query as string;
    if (!query) throw new McpError(ErrorCode.InvalidParams, '"query" is required for compound_search');
    const limit = (args.limit as number) || 20;

    const resp = await this.api.get('/molecule/search.json', {
      params: { q: query, limit },
    });

    const molecules = (resp.data?.molecules || []).map((m: any) => ({
      molecule_chembl_id: m.molecule_chembl_id,
      pref_name: m.pref_name,
      max_phase: m.max_phase,
      molecule_type: m.molecule_type,
      canonical_smiles: m.molecule_structures?.canonical_smiles,
      molecular_weight: m.molecule_properties?.full_mwt,
      alogp: m.molecule_properties?.alogp,
      hba: m.molecule_properties?.hba,
      hbd: m.molecule_properties?.hbd,
      psa: m.molecule_properties?.psa,
      num_ro5_violations: m.molecule_properties?.num_ro5_violations,
    }));

    return this.ok({
      query,
      total: resp.data?.page_meta?.total_count,
      count: molecules.length,
      molecules,
    });
  }

  // ---------------------------------------------------------------------------
  // target_search
  // ---------------------------------------------------------------------------
  private async targetSearch(args: Record<string, unknown>) {
    const query = args.query as string;
    if (!query) throw new McpError(ErrorCode.InvalidParams, '"query" is required for target_search');
    const limit = (args.limit as number) || 20;

    const resp = await this.api.get('/target/search.json', {
      params: { q: query, limit },
    });

    const targets = (resp.data?.targets || []).map((t: any) => ({
      target_chembl_id: t.target_chembl_id,
      pref_name: t.pref_name,
      organism: t.organism,
      target_type: t.target_type,
      components: (t.target_components || []).map((c: any) => ({
        accession: c.accession,
        synonyms: (c.target_component_synonyms || [])
          .slice(0, 5)
          .map((s: any) => s.component_synonym),
      })),
    }));

    return this.ok({
      query,
      total: resp.data?.page_meta?.total_count,
      count: targets.length,
      targets,
    });
  }

  // ---------------------------------------------------------------------------
  // get_bioactivity
  // ---------------------------------------------------------------------------
  private async getBioactivity(args: Record<string, unknown>) {
    const chemblId = args.chembl_id as string;
    if (!chemblId) throw new McpError(ErrorCode.InvalidParams, '"chembl_id" is required for get_bioactivity');
    const limit = (args.limit as number) || 20;
    const targetId = args.target_id as string | undefined;

    const params: Record<string, unknown> = {
      molecule_chembl_id: chemblId,
      limit,
    };
    if (targetId) params.target_chembl_id = targetId;

    const resp = await this.api.get('/activity.json', { params });

    const activities = (resp.data?.activities || []).map((a: any) => ({
      standard_type: a.standard_type,
      standard_value: a.standard_value,
      standard_units: a.standard_units,
      standard_relation: a.standard_relation,
      pchembl_value: a.pchembl_value,
      target_pref_name: a.target_pref_name,
      target_chembl_id: a.target_chembl_id,
      assay_type: a.assay_type,
      assay_description: a.assay_description,
    }));

    return this.ok({
      chembl_id: chemblId,
      target_id: targetId || null,
      total: resp.data?.page_meta?.total_count,
      count: activities.length,
      activities,
    });
  }

  // ---------------------------------------------------------------------------
  // get_mechanism
  // ---------------------------------------------------------------------------
  private async getMechanism(args: Record<string, unknown>) {
    const chemblId = args.chembl_id as string;
    if (!chemblId) throw new McpError(ErrorCode.InvalidParams, '"chembl_id" is required for get_mechanism');

    const resp = await this.api.get('/mechanism.json', {
      params: { molecule_chembl_id: chemblId },
    });

    const mechanisms = (resp.data?.mechanisms || []).map((m: any) => ({
      mechanism_of_action: m.mechanism_of_action,
      action_type: m.action_type,
      target_chembl_id: m.target_chembl_id,
      max_phase: m.max_phase,
      mechanism_refs: (m.mechanism_refs || []).map((r: any) => ({
        ref_type: r.ref_type,
        ref_id: r.ref_id,
        ref_url: r.ref_url,
      })),
    }));

    return this.ok({
      chembl_id: chemblId,
      count: mechanisms.length,
      mechanisms,
    });
  }

  // ---------------------------------------------------------------------------
  // drug_search
  // ---------------------------------------------------------------------------
  private async drugSearch(args: Record<string, unknown>) {
    const query = args.query as string;
    if (!query) throw new McpError(ErrorCode.InvalidParams, '"query" is required for drug_search');
    const limit = (args.limit as number) || 20;

    // Primary: search drug_indication endpoint by indication text
    try {
      const resp = await this.api.get('/drug_indication/search.json', {
        params: { q: query, limit },
      });

      const indications = (resp.data?.drug_indications || []).map((d: any) => ({
        molecule_chembl_id: d.molecule_chembl_id,
        mesh_heading: d.mesh_heading,
        efo_term: d.efo_term,
        max_phase_for_ind: d.max_phase_for_ind,
        indication_refs: (d.indication_refs || []).slice(0, 3).map((r: any) => ({
          ref_type: r.ref_type,
          ref_id: r.ref_id,
          ref_url: r.ref_url,
        })),
      }));

      if (indications.length > 0) {
        // Fetch molecule names for the unique IDs
        const uniqueIds = [...new Set(indications.map((i: any) => i.molecule_chembl_id))].slice(0, 10);
        const nameMap: Record<string, string> = {};

        for (const id of uniqueIds) {
          try {
            const molResp = await this.api.get(`/molecule/${id}.json`);
            nameMap[id as string] = molResp.data?.pref_name || id;
          } catch {
            nameMap[id as string] = id as string;
          }
        }

        const enriched = indications.map((i: any) => ({
          ...i,
          drug_name: nameMap[i.molecule_chembl_id] || i.molecule_chembl_id,
        }));

        return this.ok({
          query,
          search_type: 'indication',
          total: resp.data?.page_meta?.total_count,
          count: enriched.length,
          results: enriched,
        });
      }
    } catch {
      // Fallback to molecule search
    }

    // Fallback: search molecules by name
    const molResp = await this.api.get('/molecule/search.json', {
      params: { q: query, limit },
    });

    const drugs = (molResp.data?.molecules || [])
      .filter((m: any) => m.max_phase >= 1)
      .map((m: any) => ({
        molecule_chembl_id: m.molecule_chembl_id,
        pref_name: m.pref_name,
        max_phase: m.max_phase,
        molecule_type: m.molecule_type,
        first_approval: m.first_approval,
      }));

    return this.ok({
      query,
      search_type: 'molecule_name',
      count: drugs.length,
      results: drugs,
    });
  }

  // ---------------------------------------------------------------------------
  // get_admet
  // ---------------------------------------------------------------------------
  private async getAdmet(args: Record<string, unknown>) {
    const chemblId = args.chembl_id as string;
    if (!chemblId) throw new McpError(ErrorCode.InvalidParams, '"chembl_id" is required for get_admet');

    const resp = await this.api.get(`/molecule/${chemblId}.json`);
    const props = resp.data?.molecule_properties || {};

    return this.ok({
      chembl_id: chemblId,
      pref_name: resp.data?.pref_name,
      max_phase: resp.data?.max_phase,
      properties: {
        full_mwt: props.full_mwt,
        alogp: props.alogp,
        psa: props.psa,
        hba: props.hba,
        hbd: props.hbd,
        num_ro5_violations: props.num_ro5_violations,
        ro3_pass: props.ro3_pass,
        qed_weighted: props.qed_weighted,
        aromatic_rings: props.aromatic_rings,
        heavy_atoms: props.heavy_atoms,
        rtb: props.rtb,
        cx_logp: props.cx_logp,
        cx_logd: props.cx_logd,
        molecular_species: props.molecular_species,
      },
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('ChEMBL MCP server running on stdio');
  }
}

const server = new ChEMBLServer();
server.run().catch(console.error);
