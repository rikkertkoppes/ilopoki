export type Value = number | number[];
export type Evaluator = (u: number, v?: number) => Value;

export function combine(type: 'sum' | 'difference', values: Value[]): Value {
    if (!values.length) throw new TypeError('An operand is required.');
    const first = values[0],
        sign = type === 'difference' ? -1 : 1;
    if (typeof first === 'number')
        return values.slice(1).reduce<number>((result, value) => {
            if (typeof value !== 'number')
                throw new TypeError('Expected matching numbers.');
            return result + sign * value;
        }, first);
    if (
        !values.every(
            (value) => Array.isArray(value) && value.length === first.length,
        )
    )
        throw new TypeError('Tuple lengths must match.');
    return first.map((value, k) =>
        values
            .slice(1)
            .reduce<number>(
                (result, next) => result + sign * (next as number[])[k],
                value,
            ),
    );
}
