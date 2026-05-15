/**
 * Sample input: an "order service" that touches the user service.
 *
 * Notice that @graph-connects can point at targets defined in other files
 * (here, `getUserById` and the `users` table). The library doesn't resolve
 * those targets to canonical node ids — that's a downstream concern, since
 * resolution rules vary by project.
 */

/**
 * @graph-node ApiEndpoint
 * @graph-stack order-service
 * @graph-domain Commerce
 * @graph-business POST /orders — create a new order for an authenticated user.
 * @graph-connects getUserById [calls] verify that the buyer exists
 * @graph-connects orders [writes_to, via:id] insert a new order row
 * @graph-connects order-events [publishes] emit order.created
 */
export async function postOrders(buyerId: string): Promise<unknown> {
  return { buyerId };
}

/**
 * @graph-node CronSchedule
 * @graph-stack order-service
 * @graph-domain Commerce
 * @graph-business Nightly job that closes orders left in pending state for too long.
 * @graph-connects orders [reads_from, via:status] find stale pending orders
 * @graph-connects orders [writes_to, via:id] mark them as expired
 */
export const nightlyOrderSweeper = {
  schedule: '0 3 * * *',
};
