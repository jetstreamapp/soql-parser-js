import { describe, expect, it } from 'vitest';
import { FieldSubquery, parseQuery } from '../src';
import * as utils from '../src/api/public-utils';
import { testCases } from './public-utils-test-data';

/** Resolves a dot separated path against an object, e.g. `Owner.Profile.Name` */
function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<any>((value, key) => (value == null ? undefined : value[key]), obj);
}

describe('getField', () => {
  it('Should compose Field', () => {
    expect(utils.getField('Id')).toEqual({ type: 'Field', field: 'Id' });
    expect(utils.getField({ field: 'Id' })).toEqual({
      type: 'Field',
      field: 'Id',
      objectPrefix: undefined,
    });
    expect(utils.getField({ field: 'Id', objectPrefix: 'a' })).toEqual({
      type: 'Field',
      field: 'Id',
      objectPrefix: 'a',
    });
  });
  it('Should compose FieldFunctionExpression', () => {
    expect(utils.getField({ functionName: 'COUNT' })).toEqual({
      type: 'FieldFunctionExpression',
      functionName: 'COUNT',
      parameters: [],
      alias: undefined,
    });
    expect(utils.getField({ functionName: 'FORMAT', parameters: ['Amount'] })).toEqual({
      type: 'FieldFunctionExpression',
      functionName: 'FORMAT',
      parameters: ['Amount'],
      alias: undefined,
    });
    expect(utils.getField({ functionName: 'FORMAT', parameters: 'Amount' })).toEqual({
      type: 'FieldFunctionExpression',
      functionName: 'FORMAT',
      parameters: ['Amount'],
      alias: undefined,
    });
    expect(utils.getField({ functionName: 'FORMAT', parameters: ['Amount'], alias: 'amt' })).toEqual({
      type: 'FieldFunctionExpression',
      functionName: 'FORMAT',
      parameters: ['Amount'],
      alias: 'amt',
    });
    expect(
      utils.getField({
        functionName: 'FORMAT',
        parameters: [
          {
            type: 'FieldFunctionExpression',
            functionName: 'convertCurrency',
            parameters: ['amount'],
          },
        ],
        alias: 'convertedCurrency',
      }),
    ).toEqual({
      type: 'FieldFunctionExpression',
      functionName: 'FORMAT',
      parameters: [
        {
          type: 'FieldFunctionExpression',
          functionName: 'convertCurrency',
          parameters: ['amount'],
        },
      ],
      alias: 'convertedCurrency',
    });
    expect(
      utils.getField({
        functionName: 'FORMAT',
        parameters: {
          type: 'FieldFunctionExpression',
          functionName: 'convertCurrency',
          parameters: ['amount'],
        },
        alias: 'convertedCurrency',
      }),
    ).toEqual({
      type: 'FieldFunctionExpression',
      functionName: 'FORMAT',
      parameters: [
        {
          type: 'FieldFunctionExpression',
          functionName: 'convertCurrency',
          parameters: ['amount'],
        },
      ],
      alias: 'convertedCurrency',
    });
  });
  it('Should compose FieldRelationship', () => {
    expect(utils.getField({ field: 'Id', relationships: ['Account', 'User'] })).toEqual({
      type: 'FieldRelationship',
      field: 'Id',
      relationships: ['Account', 'User'],
      objectPrefix: undefined,
    });
    expect(utils.getField({ field: 'Id', objectPrefix: 'c', relationships: ['Account', 'User'] })).toEqual({
      type: 'FieldRelationship',
      field: 'Id',
      relationships: ['Account', 'User'],
      objectPrefix: 'c',
    });
  });
  it('Should compose FieldSubquery', () => {
    expect(
      utils.getField({
        subquery: {
          fields: [
            {
              type: 'FieldRelationship',
              field: 'LastName',
              relationships: ['Contact'],
              rawValue: 'Contact.LastName',
            },
          ],
          relationshipName: 'Bars',
          sObjectPrefix: ['Account', 'Contact', 'Foo'],
        },
      }),
    ).toEqual({
      type: 'FieldSubquery',
      subquery: {
        fields: [
          {
            type: 'FieldRelationship',
            field: 'LastName',
            relationships: ['Contact'],
            rawValue: 'Contact.LastName',
          },
        ],
        relationshipName: 'Bars',
        sObjectPrefix: ['Account', 'Contact', 'Foo'],
      },
    });
  });
  it('Should compose FieldTypeof', () => {
    expect(
      utils.getField({
        field: 'What',
        conditions: [
          {
            type: 'WHEN',
            objectType: 'Account',
            fieldList: ['Phone', 'NumberOfEmployees'],
          },
          {
            type: 'WHEN',
            objectType: 'Opportunity',
            fieldList: ['Amount', 'CloseDate'],
          },
          {
            type: 'ELSE',
            fieldList: ['Name', 'Email'],
          },
        ],
      }),
    ).toEqual({
      type: 'FieldTypeof',
      field: 'What',
      conditions: [
        {
          type: 'WHEN',
          objectType: 'Account',
          fieldList: ['Phone', 'NumberOfEmployees'],
        },
        {
          type: 'WHEN',
          objectType: 'Opportunity',
          fieldList: ['Amount', 'CloseDate'],
        },
        {
          type: 'ELSE',
          fieldList: ['Name', 'Email'],
        },
      ],
    });
  });
  it('Should fail with invalid combination of data', () => {
    expect(() => utils.getField({})).toThrow(TypeError);
    expect(() => utils.getField({ objectPrefix: 'foo' } as any)).toThrow(TypeError);
    expect(() => utils.getField({ parameters: 'foo' } as any)).toThrow(TypeError);
    expect(() => utils.getField({ parameters: ['foo'] } as any)).toThrow(TypeError);
    expect(() => utils.getField({ alias: 'foo' } as any)).toThrow(TypeError);
    expect(() => utils.getField({ relationships: ['foo'] } as any)).toThrow(TypeError);
    expect(() => utils.getField({ conditions: [] } as any)).toThrow(TypeError);
    expect(() =>
      utils.getField({
        conditions: [
          {
            type: 'WHEN',
            objectType: 'Account',
            fieldList: ['Phone', 'NumberOfEmployees'],
          },
        ],
      } as any),
    ).toThrow(TypeError);
  });
});

describe('getFlattenedFields', () => {
  testCases.forEach(testCase => {
    it(`Should create fields from query - Test Case: ${testCase.testCase}`, () => {
      const fields = utils.getFlattenedFields(testCase.query);
      expect(fields).toEqual(testCase.expectedFields);
      fields.forEach(field => {
        expect(getPath(testCase.sfdcObj, field)).not.toBeUndefined();
      });
    });
  });

  it('Should use only the alias when an aggregate function of a relationship field is nested in another function', () => {
    const query = parseQuery('SELECT Email, FORMAT(MAX(Account.CreatedDate)) newest FROM Contact GROUP BY Email');
    expect(utils.getFlattenedFields(query)).toEqual(['Email', 'newest']);
  });

  it('Should keep the relationship path for an aliased function that is not an aggregate', () => {
    const query = parseQuery('SELECT Id, FORMAT(Account.CreatedDate) created FROM Contact');
    expect(utils.getFlattenedFields(query)).toEqual(['Id', 'Account.created']);
  });

  ['ROLLUP', 'CUBE'].forEach(fn => {
    it(`Should remove the relationship from fields grouped with ${fn}`, () => {
      const query = parseQuery(
        `SELECT Account.Industry, LeadSource, COUNT(Id) cnt FROM Contact GROUP BY ${fn}(Account.industry, LeadSource)`,
      );
      expect(utils.getFlattenedFields(query)).toEqual(['Industry', 'LeadSource', 'cnt']);
    });
  });

  it(`Should allow a FieldSubquery to be passed in`, () => {
    const fieldSubquery: FieldSubquery = {
      type: 'FieldSubquery',
      subquery: { fields: [{ type: 'Field', field: 'LastName' }], relationshipName: 'Contacts' },
    };
    const fields = utils.getFlattenedFields(fieldSubquery);
    expect(fields).toEqual(['LastName']);
  });

  it(`Should allow a Subquery to be passed in`, () => {
    const fieldSubquery: FieldSubquery = {
      type: 'FieldSubquery',
      subquery: { fields: [{ type: 'Field', field: 'LastName' }], relationshipName: 'Contacts' },
    };
    const fields = utils.getFlattenedFields(fieldSubquery.subquery);
    expect(fields).toEqual(['LastName']);
  });

  it('Should use only the alias for GROUPING() of a relationship field', () => {
    const query = parseQuery(
      'SELECT Account.Industry ind, GROUPING(Account.Industry) grp, COUNT(Id) cnt FROM Contact GROUP BY ROLLUP(Account.Industry)',
    );
    expect(utils.getFlattenedFields(query)).toEqual(['ind', 'grp', 'cnt']);
  });

  it('Should number GROUPING() without an alias along with the other aggregate expressions', () => {
    const query = parseQuery(
      'SELECT LeadSource, GROUPING(LeadSource), GROUPING(Account.Industry), COUNT(Id) FROM Contact GROUP BY CUBE(LeadSource, Account.Industry)',
    );
    expect(utils.getFlattenedFields(query)).toEqual(['LeadSource', 'expr0', 'expr1', 'expr2']);
  });

  it('Should recognize GROUPING() in any letter case on a composed query', () => {
    const fields = utils.getFlattenedFields({
      fields: [
        { type: 'FieldFunctionExpression', functionName: 'grouping', parameters: ['Account.Industry'], alias: 'grp' },
        { type: 'FieldFunctionExpression', functionName: 'Grouping', parameters: ['Account.Industry'] },
      ],
      sObject: 'Contact',
    });
    expect(fields).toEqual(['grp', 'expr0']);
  });

  it(`Should not blow up with invalid input`, () => {
    expect(utils.getFlattenedFields({})).toEqual([]);
    expect(utils.getFlattenedFields(null as any)).toEqual([]);
    expect(utils.getFlattenedFields({ fields: [] })).toEqual([]);
  });
});
