const config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)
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
: '<rootDir>/src/$1',
    '^server-only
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
: '<rootDir>/jest.server-only-mock.js',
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
