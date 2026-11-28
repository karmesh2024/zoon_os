import { isToolAllowed, filterToolsByRole, resolveAgentConfig } from './src/core/swarm/universal-agent-roles.js';
import { isToolAllowedForRole } from './src/core/swarm/role-tool-matrix.js';

async function runEmpiricalTest() {
  console.log('=== 🧪 Empirical Test: Legacy Agent Tool Permissions (Current Code) ===\n');

  console.log('1. Checking isToolAllowed for Legacy Agents (accounting & researcher):');
  console.log('isToolAllowed("file-write", "accounting"):', isToolAllowed('file-write', 'accounting'));      // Expected: false
  console.log('isToolAllowed("get_real_data", "accounting"):', isToolAllowed('get_real_data', 'accounting'));   // Expected: true
  console.log('isToolAllowed("web-search", "researcher"):', isToolAllowed('web-search', 'researcher'));      // Expected: true
  console.log('isToolAllowed("get_real_data", "researcher"):', isToolAllowed('get_real_data', 'researcher'));  // Expected: false

  console.log('\n2. Checking filterToolsByRole output:');
  const sampleTools = {
    'get_real_data': { id: 'get_real_data' },
    'file-write': { id: 'file-write' },
    'web-search': { id: 'web-search' },
    'export-word': { id: 'export-word' },
    'financial-calc-earnings': { id: 'financial-calc-earnings' }
  };

  const acctConfig = await resolveAgentConfig('accounting');
  console.log('Accounting resolved config role:', acctConfig.role);
  const acctFiltered = filterToolsByRole('accounting', acctConfig, sampleTools);
  console.log('Accounting Allowed Tools:', acctFiltered.filteredNames);

  const resConfig = await resolveAgentConfig('researcher');
  console.log('\nResearcher resolved config role:', resConfig.role);
  const resFiltered = filterToolsByRole('researcher', resConfig, sampleTools);
  console.log('Researcher Allowed Tools:', resFiltered.filteredNames);
}

runEmpiricalTest();
