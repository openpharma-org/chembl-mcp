# Unofficial ChEMBL MCP Server

Model Context Protocol (MCP) server for accessing the EMBL-EBI ChEMBL database of bioactive drug-like compounds. Provides access to 2.4M+ compounds, 1.5M+ assays, and 16M+ bioactivity measurements from ChEMBL v34.

## Features

- **Single unified tool** (`chembl_info`) with 6 methods
- No API key required — uses the public ChEMBL REST API
- Compound search by name, SMILES, or ChEMBL ID
- Biological target search (proteins, genes, receptors)
- Bioactivity data (IC50, EC50, Ki, Kd) with pChEMBL values
- Mechanism of action and target binding information
- Drug indication search
- ADMET properties and drug-likeness (QED, Rule of Five)

## Installation

```bash
cd chembl-mcp-server
npm install
npm run build
```

## Usage

```json
{
  "mcpServers": {
    "chembl-mcp-server": {
      "command": "node",
      "args": ["/path/to/chembl-mcp-server/build/index.js"]
    }
  }
}
```

## Tool: chembl_info

Single unified tool with multiple methods accessed via the `method` parameter.

### Methods

#### 1. compound_search

Search compounds by name, SMILES structure, or ChEMBL ID.

```json
{
  "method": "compound_search",
  "query": "imatinib",
  "limit": 20
}
```

Returns: molecule_chembl_id, pref_name, max_phase, canonical_smiles, molecular_weight, alogp, hba, hbd, psa, num_ro5_violations.

#### 2. target_search

Search biological targets (proteins, genes, receptors).

```json
{
  "method": "target_search",
  "query": "EGFR",
  "limit": 20
}
```

Returns: target_chembl_id, pref_name, organism, target_type, components (accession, synonyms).

#### 3. get_bioactivity

Retrieve bioactivity data for compound-target interactions.

```json
{
  "method": "get_bioactivity",
  "chembl_id": "CHEMBL25",
  "target_id": "CHEMBL2094253",
  "limit": 20
}
```

Returns: standard_type (IC50/EC50/Ki), standard_value, standard_units, pchembl_value, target_pref_name, assay_type.

#### 4. get_mechanism

Get mechanism of action and target binding information.

```json
{
  "method": "get_mechanism",
  "chembl_id": "CHEMBL25"
}
```

Returns: mechanism_of_action, action_type (Inhibitor/Agonist/Antagonist), target_chembl_id, max_phase, mechanism_refs.

#### 5. drug_search

Search drugs by indication or name. Searches drug_indication endpoint first, falls back to molecule search.

```json
{
  "method": "drug_search",
  "query": "breast cancer",
  "limit": 20
}
```

Returns: molecule_chembl_id, drug_name, mesh_heading, efo_term, max_phase_for_ind.

#### 6. get_admet

Get ADMET properties (Absorption, Distribution, Metabolism, Excretion, Toxicity).

```json
{
  "method": "get_admet",
  "chembl_id": "CHEMBL941"
}
```

Returns: full_mwt, alogp, psa, hba, hbd, num_ro5_violations, qed_weighted, aromatic_rings, rtb, cx_logp, cx_logd.

## Example Queries with Claude

Once configured, you can ask Claude:

- "Search ChEMBL for compounds related to imatinib"
- "What are the ADMET properties of aspirin (CHEMBL25)?"
- "Find bioactivity data for CHEMBL941 against kinase targets"
- "What is the mechanism of action of CHEMBL25?"
- "Search for drugs indicated for breast cancer"
- "Find biological targets related to EGFR"

## Key Reference Values

- **ChEMBL IDs**: "CHEMBL25" (aspirin), "CHEMBL941" (imatinib), "CHEMBL203" (EGFR)
- **max_phase**: 4 = approved drug, 3 = Phase III, 2 = Phase II, 1 = Phase I
- **QED score**: 0-1 (>0.67 good, 0.49-0.67 moderate, <0.49 poor drug-likeness)
- **Rule of Five**: MW<500, LogP<5, HBD≤5, HBA≤10 (0 violations = likely orally bioavailable)
- **PSA**: <140 Å² oral bioavailability, <90 Å² CNS penetration
- **pChEMBL**: -log(activity), higher = more potent

## Data Source

- **Database**: ChEMBL v34 (EMBL-EBI)
- **Compounds**: 2.4M+ bioactive molecules
- **Assays**: 1.5M+ biological assays
- **Activities**: 16M+ bioactivity measurements
- **API**: https://www.ebi.ac.uk/chembl/api/data/
- **Rate limits**: No hard limits, but respectful usage encouraged

## License

MIT
