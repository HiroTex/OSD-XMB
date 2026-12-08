//////////////////////////////////////////////////////////////////////////
///*				   			 THREAD								  *///
/// 				   		  										   ///
///		    This will handle all thread-related work operations.	   ///
/// 				   		  										   ///
//////////////////////////////////////////////////////////////////////////

const MainMutex = new Mutex();
const Tasks = (() => {
    const queue = [];
    let isRunning = false;

    return {
        Push: function (fun) {
            queue.push(() => {
                MainMutex.lock();
                try {
                    fun();
                } catch (e) {
                    xlog(e);
                } finally {
                    MainMutex.unlock();
                    isRunning = false;
                }
            });
        },

        Process: function () {
            if (isRunning || (queue.length === 0)) return;
            isRunning = true;
            const fun = queue.shift();
            try {
                const worker = typeof Thread === "function" ? new Thread(fun) : Threads.new(fun);
                worker.start();
            } catch (err) {
                isRunning = false;
                throw err;
            }
        },

        get isRunning() { return isRunning; },
        get length() { return queue.length; }
    };
})();
