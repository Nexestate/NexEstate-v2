import { execSync } from 'node:child_process';

const env = {
  ...process.env,
  VITE_QA_DEMO: 'true',
};

execSync('npm run build', { stdio: 'inherit', env, shell: true });