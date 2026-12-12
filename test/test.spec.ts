import { describe, expect, it } from 'vitest';
import { Compose, composeQuery, formatQuery, parseQuery, Query } from '../src';
import { MAX_INDENT_UNITS, resolveFormatOptions } from '../src/formatter/formatter';
import { isQueryValid, MAX_NESTING_DEPTH } from '../src/parser/parser';
import { testCases } from './test-cases';
import testCasesForComposeStandAlone from './test-cases-compose';
import testCasesForFormat from './test-cases-for-format';
import testCasesForIsValid from './test-cases-for-is-valid';
import { removeComposeOnlyFields } from './test-utils';

const replacements = [{ matching: / last /i, replace: ' LAST ' }];

// Uncomment these to easily test one specific query - useful for troubleshooting/bug-fixing

// describe.only('parse queries', () => {
//   const testCase = testCases.find(tc => tc.testCase === 118);
//   it(`should correctly parse test case ${testCase.testCase} - ${testCase.soql}`, () => {
//     const soqlQuery = parseQuery(testCase.soql, testCase.options);
//     console.log(soqlQuery);
//     const soqlQueryWithoutUndefinedProps = JSON.parse(JSON.stringify(soqlQuery));
//     expect(testCase.output).toEqual(soqlQueryWithoutUndefinedProps);
//   });
// });

// describe.only('compose queries', () => {
//   const testCase = testCases.find(tc => tc.testCase === 104);
//   it(`should compose correctly - test case ${testCase.testCase} - ${testCase.soql}`, () => {
//     const soqlQuery = composeQuery(removeComposeOnlyFields(parseQuery(testCase.soql, testCase.options)));
//     let soql = testCase.soqlComposed || testCase.soql;
//     replacements.forEach(replacement => (soql = soql.replace(replacement.matching, replacement.replace)));
//     expect(soqlQuery).toEqual(soql);
//   });
// });

// describe.only('compose queries - standalone', () => {
//   testCasesForComposeStandAlone.forEach(testCase => {
//     it(`should correctly compose test case ${testCase.testCase} - ${testCase.soql}`, () => {
//       const soqlQuery = composeQuery(parseQuery(testCase.soql, testCase.options));
//       expect(testCase.soql).toEqual(soqlQuery);
//     });
//   });
// });

// describe.only('Test valid queries', () => {
//   testCasesForIsValid
//     .filter(testCase => testCase.isValid)
//     .forEach(testCase => {
//       it(`should identify valid queries - test case ${testCase.testCase} - ${testCase.soql}`, () => {
//         const isValid = isQueryValid(testCase.soql, testCase.options);
//         expect(parseQuery(testCase.soql, testCase.options)).to.not.throw;
//         expect(isValid).toEqual(testCase.isValid);
//       });
//     });

//   testCasesForIsValid
//     .filter(testCase => !testCase.isValid)
//     .forEach(testCase => {
//       it(`should identify invalid queries - test case ${testCase.testCase} - ${testCase.soql}`, () => {
//         const isValid = isQueryValid(testCase.soql, testCase.options);
//         expect(isValid).toEqual(testCase.isValid);
//       });
//     });
// });

// describe.only('format queries', () => {
//   const testCase = testCasesForFormat.find(tc => tc.testCase === 17);
//   it(`should format query - test case ${testCase.testCase} - ${testCase.soql}`, () => {
//     const formattedQuery = formatQuery(testCase.soql, testCase.formatOptions);
//     expect(formattedQuery).toEqual(testCase.formattedSoql);
//   });
// });

describe('parse queries', () => {
  testCases.forEach(testCase => {
    it(`should correctly parse test case ${testCase.testCase} - ${testCase.soql}`, () => {
      const soqlQuery = parseQuery(testCase.soql, testCase.options);
      expect(testCase.output).toEqual(soqlQuery);
    });
  });
});

describe('compose queries', () => {
  testCases.forEach(testCase => {
    it(`should compose correctly - test case ${testCase.testCase} - ${testCase.soql}`, () => {
      const soqlQuery = composeQuery(removeComposeOnlyFields(parseQuery(testCase.soql, testCase.options)));
      let soql = testCase.soqlComposed || testCase.soql;
      replacements.forEach(replacement => (soql = soql.replace(replacement.matching, replacement.replace)));
      expect(soqlQuery).toEqual(soql);
    });
    it(`should have valid composed queries - test case ${testCase.testCase} - ${testCase.soql}`, () => {
      const soqlQuery = composeQuery(removeComposeOnlyFields(parseQuery(testCase.soql, testCase.options)));
      expect(isQueryValid(soqlQuery, testCase.options)).toEqual(true);
    });
  });
  it('Should add single quotes to WHERE clause if not already exists', () => {
    const query: Query = {
      fields: [
        {
          type: 'Field',
          field: 'Id',
        },
      ],
      sObject: 'Account',
      where: {
        left: {
          field: 'Foo',
          operator: 'IN',
          value: ['1', '2', '3'],
          literalType: 'STRING',
        },
        operator: 'OR',
        right: {
          left: {
            field: 'Bar',
            operator: '=',
            value: 'foo',
            literalType: 'STRING',
          },
        },
      },
    };
    const soqlQuery = composeQuery(query);
    expect(soqlQuery).toEqual(`SELECT Id FROM Account WHERE Foo IN ('1', '2', '3') OR Bar = 'foo'`);
  });
  it('Should not add extraneous order by clauses', () => {
    const query: Query = {
      fields: [
        {
          type: 'Field',
          field: 'Id',
        },
      ],
      sObject: 'Account',
      orderBy: [],
    };
    const soqlQuery = composeQuery(query);
    expect(soqlQuery).toEqual(`SELECT Id FROM Account`);
  });

  it('Should not add extraneous group by clauses', () => {
    const query: Query = {
      fields: [
        {
          type: 'Field',
          field: 'Id',
        },
      ],
      sObject: 'Account',
      groupBy: [],
    };
    expect(composeQuery(query)).toEqual(`SELECT Id FROM Account`);
    expect(composeQuery(query, { format: true })).toEqual(`SELECT Id\nFROM Account`);
  });

  it('Should ignore an indentString that is not whitespace', () => {
    const soql = 'SELECT Id, Name FROM Account WHERE Id = 1';
    expect(formatQuery(soql, { indentString: 'XX', fieldMaxLineLength: 1 })).toEqual(
      formatQuery(soql, { indentString: '\t', fieldMaxLineLength: 1 }),
    );
    expect(formatQuery(soql, { indentString: '  ', fieldMaxLineLength: 1 })).toContain('\n  ');
  });
});

describe('compose queries - standalone', () => {
  testCasesForComposeStandAlone.forEach(testCase => {
    it(`should correctly compose test case ${testCase.testCase} - ${testCase.soql}`, () => {
      const soqlQuery = composeQuery(testCase.input);
      expect(soqlQuery).toEqual(testCase.soql);
    });
  });
});

describe('format queries', () => {
  testCasesForFormat.forEach(testCase => {
    it(`should format query - test case ${testCase.testCase} - ${testCase.soql}`, () => {
      const formattedQuery = formatQuery(testCase.soql, testCase.formatOptions);
      expect(formattedQuery).toEqual(testCase.formattedSoql);
      expect(isQueryValid(formattedQuery)).toEqual(true);
    });
  });
});

describe('validate queries', () => {
  testCasesForIsValid
    .filter(testCase => testCase.isValid)
    .forEach(testCase => {
      it(`should identify valid queries - test case ${testCase.testCase} - ${testCase.soql}`, () => {
        const isValid = isQueryValid(testCase.soql, testCase.options);
        expect(() => parseQuery(testCase.soql, testCase.options)).not.toThrow();
        expect(isValid).toEqual(testCase.isValid);
      });
    });

  testCasesForIsValid
    .filter(testCase => !testCase.isValid)
    .forEach(testCase => {
      it(`should identify invalid queries - test case ${testCase.testCase} - ${testCase.soql}`, () => {
        const isValid = isQueryValid(testCase.soql, testCase.options);
        expect(isValid).toEqual(testCase.isValid);
      });
    });
});

describe('calls individual compose methods', () => {
  // TODO: add more tests
  // We have adequate coverage of overall queries, but these are public and should have adequate coverage individually
  it(`Should compose the where clause properly`, () => {
    const soql = `SELECT Id FROM Account WHERE Name = 'Foo'`;
    const parsedQuery = parseQuery(soql);
    const composer = new Compose(parsedQuery, { autoCompose: false });
    const whereClause = composer.parseWhereOrHavingClause(parsedQuery.where!);
    expect(whereClause).toEqual(`Name = 'Foo'`);
  });
  it(`Should compose the where clause properly with semi-join`, () => {
    const soql = `SELECT Id FROM Account WHERE Id IN (SELECT AccountId FROM Contact WHERE Name LIKE '%foo%')`;
    const parsedQuery = parseQuery(soql);
    const composer = new Compose(parsedQuery, { autoCompose: false });
    const whereClause = composer.parseWhereOrHavingClause(parsedQuery.where!);
    expect(whereClause).toEqual(`Id IN (SELECT AccountId FROM Contact WHERE Name LIKE '%foo%')`);
  });
  it(`Should compose the where clause with formatting`, () => {
    const soql = `SELECT Id FROM Account WHERE Name = 'Foo' AND (Id = '1' OR Id IN (SELECT AccountId FROM Contact))`;
    const parsedQuery = parseQuery(soql);
    const composer = new Compose(parsedQuery, { autoCompose: false, format: true });
    const whereClause = composer.parseWhereOrHavingClause(parsedQuery.where!);
    expect(whereClause).toEqual(
      `Name = 'Foo'\n\tAND (\n\t\tId = '1'\n\t\tOR Id IN (\n\t\t\tSELECT AccountId\n\t\t\tFROM Contact\n\t\t)\n\t)`,
    );
  });
  it(`Should compose individual parts with and without formatting`, () => {
    const soql = `SELECT Id, (SELECT Id FROM Contacts), TYPEOF What WHEN Account THEN Phone ELSE Name END FROM Account GROUP BY Name, Type ORDER BY Name DESC, Type`;
    const parsedQuery = parseQuery(soql);
    const plain = new Compose(parsedQuery, { autoCompose: false });
    expect(plain.parseFields(parsedQuery.fields!).map(field => field.text)).toEqual([
      'Id',
      '(SELECT Id FROM Contacts)',
      'TYPEOF What WHEN Account THEN Phone ELSE Name END',
    ]);
    expect(plain.parseGroupByClause(parsedQuery.groupBy!)).toEqual('Name, Type');
    expect(plain.parseOrderBy(parsedQuery.orderBy!)).toEqual('Name DESC, Type');

    const formatted = new Compose(parsedQuery, { autoCompose: false, format: true, formatOptions: { newLineAfterKeywords: true } });
    expect(formatted.parseFields(parsedQuery.fields!).map(field => field.text)).toEqual([
      'Id',
      '(\n\tSELECT\n\t\tId\n\tFROM\n\t\tContacts\n)',
      'TYPEOF What WHEN Account THEN Phone ELSE Name END',
    ]);
    expect(formatted.parseGroupByClause(parsedQuery.groupBy!)).toEqual('Name,\n\tType');
    expect(formatted.parseOrderBy(parsedQuery.orderBy!)).toEqual('Name DESC,\n\tType');
  });
});

const nestedSubqueries = (levels: number) =>
  `SELECT Id FROM Account WHERE Id IN ${'(SELECT AccountId FROM Contact WHERE AccountId IN '.repeat(levels - 2)}(SELECT AccountId FROM Contact)${')'.repeat(levels - 2)}`;
const nestedFunctions = (levels: number) => `${'FORMAT('.repeat(levels)}Amount${')'.repeat(levels)}`;

describe('nesting depth limit', () => {
  it('should parse queries nested up to the limit', () => {
    expect(() => parseQuery(nestedSubqueries(MAX_NESTING_DEPTH))).not.toThrow();
    expect(() => parseQuery(nestedSubqueries(MAX_NESTING_DEPTH), { allowPartialQuery: true })).not.toThrow();
    // the query itself is the first level
    expect(() => parseQuery(`SELECT ${nestedFunctions(MAX_NESTING_DEPTH - 1)} FROM Opportunity`)).not.toThrow();
    expect(() =>
      parseQuery(`SELECT ${nestedFunctions(MAX_NESTING_DEPTH - 1)} FROM Opportunity`, { allowPartialQuery: true }),
    ).not.toThrow();
  });

  it('should throw a parse error instead of overflowing the stack for deeply nested subqueries', () => {
    expect(() => parseQuery(nestedSubqueries(MAX_NESTING_DEPTH + 1))).toThrow(/^Maximum nesting depth of 100 exceeded at position \d+$/);
    expect(() => parseQuery(nestedSubqueries(MAX_NESTING_DEPTH + 1), { allowPartialQuery: true })).toThrow(
      /^Maximum nesting depth of 100 exceeded at position \d+$/,
    );
    expect(() => parseQuery(`SELECT ${nestedFunctions(MAX_NESTING_DEPTH)} FROM Opportunity`, { allowPartialQuery: true })).toThrow(
      /^Maximum nesting depth of 100 exceeded at position \d+$/,
    );
    expect(() => parseQuery(nestedSubqueries(50_000))).toThrow(/^Maximum nesting depth of 100 exceeded/);
    expect(isQueryValid(nestedSubqueries(50_000))).toBe(false);
  });

  it('should throw a parse error for deeply nested functions in SELECT, WHERE, GROUP BY and ORDER BY', () => {
    const fn = nestedFunctions(50_000);
    expect(() => parseQuery(`SELECT ${fn} FROM Opportunity`)).toThrow(/^Maximum nesting depth of 100 exceeded/);
    expect(() => parseQuery(`SELECT Id FROM Opportunity WHERE ${fn} = 1`)).toThrow(/^Maximum nesting depth of 100 exceeded/);
    expect(() => parseQuery(`SELECT Id FROM Opportunity GROUP BY ROLLUP(${fn})`)).toThrow(/^Maximum nesting depth of 100 exceeded/);
    expect(() => parseQuery(`SELECT Id FROM Opportunity ORDER BY GROUPING(${fn})`)).toThrow(/^Maximum nesting depth of 100 exceeded/);
  });

  it('should count sibling constructs separately', () => {
    const fields = Array.from({ length: MAX_NESTING_DEPTH * 3 }, () => 'FORMAT(Amount)').join(', ');
    expect(() => parseQuery(`SELECT ${fields}, (SELECT Id FROM Contacts), (SELECT Id FROM Cases) FROM Account`)).not.toThrow();
  });

  it('should throw rather than recover with ignoreParseErrors or allowPartialQuery', () => {
    const limit = /^Maximum nesting depth of 100 exceeded/;
    expect(() => parseQuery(nestedSubqueries(MAX_NESTING_DEPTH + 1), { ignoreParseErrors: true })).toThrow(limit);
    expect(() => parseQuery(nestedSubqueries(50_000), { ignoreParseErrors: true })).toThrow(limit);
    expect(() =>
      parseQuery(`SELECT Id FROM Account WHERE ${nestedFunctions(200)} = 1 AND Name = 'x' LIMIT 5`, { ignoreParseErrors: true }),
    ).toThrow(limit);
    expect(() => parseQuery(`WHERE ${nestedFunctions(50_000)} = 1`, { allowPartialQuery: true })).toThrow(
      /^Maximum nesting depth of 100 exceeded/,
    );
  });
});

describe('format option bounds', () => {
  it('should cap numIndent', () => {
    expect(resolveFormatOptions({ numIndent: MAX_INDENT_UNITS }).numIndent).toBe(MAX_INDENT_UNITS);
    expect(resolveFormatOptions({ numIndent: MAX_INDENT_UNITS + 1 }).numIndent).toBe(MAX_INDENT_UNITS);
    expect(resolveFormatOptions({ numIndent: 1e9 }).numIndent).toBe(MAX_INDENT_UNITS);
    expect(resolveFormatOptions({ numIndent: Number.MAX_VALUE }).numIndent).toBe(MAX_INDENT_UNITS);
    expect(resolveFormatOptions({ numIndent: Infinity }).numIndent).toBe(1);
  });

  it('should ignore an indentString longer than the cap', () => {
    expect(resolveFormatOptions({ indentString: ' '.repeat(MAX_INDENT_UNITS) }).indentString).toBe(' '.repeat(MAX_INDENT_UNITS));
    expect(resolveFormatOptions({ indentString: ' '.repeat(MAX_INDENT_UNITS + 1) }).indentString).toBe('\t');
  });

  it('should format with out of range options without throwing', () => {
    const soql = "SELECT Id, (SELECT Id FROM Contacts) FROM Account WHERE Name = 'a' AND Id = '1'";
    const formatted = formatQuery(soql, { numIndent: 1e9, indentString: ' ' });
    expect(formatted).toContain(`\n${' '.repeat(MAX_INDENT_UNITS)}AND Id = '1'`);
    expect(formatQuery(soql, { numIndent: 2, indentString: ' '.repeat(1e6) })).toContain("\n\t\tAND Id = '1'");
  });
});
