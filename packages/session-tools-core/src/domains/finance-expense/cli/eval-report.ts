import { writeBenchmarkReport } from '../eval/report.ts';

const { report, reportPath } = await writeBenchmarkReport();

console.log(`Finance benchmark report: ${reportPath}`);
console.log(
  `dataset=${report.dataset} passed=${report.passed} failures=${report.failures.length}`,
);

if (!report.passed) {
  for (const failure of report.failures) {
    console.error(
      `${failure.case_id ?? failure.metric}: expected ${failure.expected}, actual ${failure.actual}`,
    );
  }
  process.exitCode = 1;
}
