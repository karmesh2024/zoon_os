const config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          paths: { '@/*': ['./src/*'] },
          module: 'CommonJS',
          moduleResolution: 'node',
        },
      },
    ],
  },
};

module.exports = config;
