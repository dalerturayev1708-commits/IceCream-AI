// Model identity: colour follows the model (entity), never its rank.
export const MODEL_ORDER = ['linear_regression', 'decision_tree', 'random_forest', 'knn']

export const MODEL_META = {
  linear_regression: { name: 'Linear Regression', short: 'Linear', color: 'var(--m-linear)', hex: '#c98216' },
  decision_tree: { name: 'Decision Tree', short: 'Tree', color: 'var(--m-tree)', hex: '#227a52' },
  random_forest: { name: 'Random Forest', short: 'Forest', color: 'var(--m-forest)', hex: '#e0308f' },
  knn: { name: 'KNN Regressor', short: 'KNN', color: 'var(--m-knn)', hex: '#4169d4' },
}

export const modelHex = (key) => MODEL_META[key]?.hex ?? '#1e3b2f'
export const modelName = (key) => MODEL_META[key]?.name ?? key
