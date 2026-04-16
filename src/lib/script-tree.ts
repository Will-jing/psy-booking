import type { ScriptNode } from '@prisma/client'

export interface TreeNode extends ScriptNode {
  children: TreeNode[]
}

export function buildTree(nodes: ScriptNode[]): TreeNode[] {
  const nodeMap = new Map<string, TreeNode>()
  const roots: TreeNode[] = []

  for (const node of nodes) {
    nodeMap.set(node.id, {
      ...node,
      children: [],
    })
  }

  for (const node of nodes) {
    const currentNode = nodeMap.get(node.id)
    if (!currentNode) {
      continue
    }

    if (node.parentId) {
      const parentNode = nodeMap.get(node.parentId)
      if (parentNode) {
        parentNode.children.push(currentNode)
        continue
      }
    }

    roots.push(currentNode)
  }

  return roots
}

export function detectCycle(
  nodes: ScriptNode[],
  nodeId: string,
  newParentId: string,
): boolean {
  if (nodeId === newParentId) {
    return true
  }

  const parentMap = new Map<string, string | null>()
  for (const node of nodes) {
    parentMap.set(node.id, node.parentId)
  }

  let currentId: string | null | undefined = newParentId

  while (currentId) {
    if (currentId === nodeId) {
      return true
    }

    currentId = parentMap.get(currentId) ?? null
  }

  return false
}
